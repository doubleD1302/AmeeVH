package com.stellasora.viethoa.localadb;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.SelectionKey;
import java.nio.channels.Selector;
import java.nio.channels.SocketChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.BooleanSupplier;

/**
 * Localhost-only fallback discovery for Android 11–16 Wireless Debugging ({@code adbd}).
 *
 * <p>On some OEM ROMs (notably HONOR MagicOS, Huawei EMUI, Xiaomi HyperOS on Android 14/15) or
 * Wi-Fi routers with AP/multicast isolation, Android's {@code NsdManager} fails to receive mDNS
 * responses for {@code _adb-tls-connect._tcp} even after 6-digit pairing succeeds. Because Android's
 * {@code adbd} binds {@code INADDR_ANY} on an ephemeral TCP port, this scanner probes strictly this
 * phone's own loopback ({@code 127.0.0.1}) and verified own local interface address using a bounded
 * NIO {@link Selector} and verifies any open port via an exact ADB {@code A_CNXN} wire handshake
 * ({@code A_STLS}/{@code A_AUTH}/{@code A_CNXN} reply). Pure Java (JVM-testable).
 */
final class LocalAdbPortScanner {
 static final int A_CNXN = 0x4e584e43;
 static final int A_AUTH = 0x48545541;
 static final int A_STLS = 0x534c5453;
 static final int A_VERSION = 0x01000001;
 static final int MAX_PAYLOAD = 1024 * 1024;
 static final int DEFAULT_EPHEMERAL_MIN = 32768;
 static final int DEFAULT_EPHEMERAL_MAX = 60999;
 static final int FALLBACK_RANGE_MIN = 30000;
 static final int FALLBACK_RANGE_MAX = 65535;
 static final int DEFAULT_MAX_IN_FLIGHT = 48;
 static final int DEFAULT_CONNECT_TIMEOUT_MS = 220;
 static final int DEFAULT_PROBE_TIMEOUT_MS = 350;

 private static final byte[] HOST_IDENTITY = "host::\0".getBytes(StandardCharsets.US_ASCII);

 private LocalAdbPortScanner() {}

 static final class Endpoint {
  final String host;
  final int port;
  final String protocol;

  Endpoint(String host, int port, String protocol) {
   this.host = host;
   this.port = port;
   this.protocol = protocol;
  }
 }

 private static final class Pending {
  final int port;
  final long deadlineNanos;

  Pending(int port, long deadlineNanos) {
   this.port = port;
   this.deadlineNanos = deadlineNanos;
  }
 }

 /** Builds the standard 31-byte ADB A_CNXN handshake packet used to identify a local adbd listener. */
 static byte[] buildAdbConnectProbePacket() {
  int checksum = 0;
  for (byte b : HOST_IDENTITY) checksum += (b & 0xFF);
  ByteBuffer buf = ByteBuffer.allocate(24 + HOST_IDENTITY.length).order(ByteOrder.LITTLE_ENDIAN);
  buf.putInt(A_CNXN);
  buf.putInt(A_VERSION);
  buf.putInt(MAX_PAYLOAD);
  buf.putInt(HOST_IDENTITY.length);
  buf.putInt(checksum);
  buf.putInt(A_CNXN ^ 0xFFFFFFFF);
  buf.put(HOST_IDENTITY);
  return buf.array();
 }

 /** Parses a Linux {@code ip_local_port_range} line (e.g. {@code "32768\t60999"}). */
 static int[] parseEphemeralRangeText(String raw) {
  if (raw == null) return new int[]{DEFAULT_EPHEMERAL_MIN, DEFAULT_EPHEMERAL_MAX};
  String[] parts = raw.trim().split("\\s+");
  if (parts.length >= 2) {
   try {
    int lo = Integer.parseInt(parts[0]);
    int hi = Integer.parseInt(parts[1]);
    if (lo >= 1024 && lo <= hi && hi <= 65535) {
     return new int[]{lo, hi};
    }
   } catch (NumberFormatException ignored) {}
  }
  return new int[]{DEFAULT_EPHEMERAL_MIN, DEFAULT_EPHEMERAL_MAX};
 }

 /** Reads the device kernel's ephemeral port range, falling back to Android's default 32768..60999. */
 static int[] readEphemeralRange() {
  try {
   Path p = Paths.get("/proc/sys/net/ipv4/ip_local_port_range");
   if (Files.isReadable(p)) {
    byte[] data = Files.readAllBytes(p);
    return parseEphemeralRangeText(new String(data, StandardCharsets.US_ASCII));
   }
  } catch (Throwable ignored) {}
  return new int[]{DEFAULT_EPHEMERAL_MIN, DEFAULT_EPHEMERAL_MAX};
 }

 /** Orders ranges to check kernel ephemeral ports first, then remaining 30000..65535 ports, then 5555. */
 static List<int[]> buildPortRanges(int[] ephemeral) {
  int lo = (ephemeral != null && ephemeral.length == 2) ? ephemeral[0] : DEFAULT_EPHEMERAL_MIN;
  int hi = (ephemeral != null && ephemeral.length == 2) ? ephemeral[1] : DEFAULT_EPHEMERAL_MAX;
  if (lo < 1024 || hi > 65535 || lo > hi) {
   lo = DEFAULT_EPHEMERAL_MIN;
   hi = DEFAULT_EPHEMERAL_MAX;
  }
  List<int[]> ranges = new ArrayList<>(4);
  ranges.add(new int[]{lo, hi});
  if (FALLBACK_RANGE_MIN < lo) {
   ranges.add(new int[]{FALLBACK_RANGE_MIN, Math.min(lo - 1, FALLBACK_RANGE_MAX)});
  }
  if (hi < FALLBACK_RANGE_MAX) {
   ranges.add(new int[]{Math.max(hi + 1, FALLBACK_RANGE_MIN), FALLBACK_RANGE_MAX});
  }
  if (5555 < lo || 5555 > hi) {
   ranges.add(new int[]{5555, 5555});
  }
  return ranges;
 }

 /** Strict guard: only allows loopback or an IP address bound to a local interface of this device. */
 static boolean isOwnLocalHost(String host) {
  if (host == null) return false;
  String h = host.trim();
  if (h.isEmpty()) return false;
  if ("127.0.0.1".equals(h) || "::1".equals(h) || "localhost".equals(h)) return true;
  if (!(h.matches("[0-9.]+") || (h.contains(":") && h.matches("[0-9a-fA-F:.]+(%[A-Za-z0-9_.-]+)?")))) {
   return false;
  }
  try {
   InetAddress addr = InetAddress.getByName(h);
   if (addr.isAnyLocalAddress()) return false;
   return addr.isLoopbackAddress() || NetworkInterface.getByInetAddress(addr) != null;
  } catch (Throwable ignored) {
   return false;
  }
 }

 /** Quick blocking TCP check on a single local endpoint (used only for loopback verification). */
 static boolean isTcpOpen(String host, int port, int timeoutMs) {
  if (port < 1024 || port > 65535 || !isOwnLocalHost(host)) return false;
  int ms = Math.max(80, Math.min(2000, timeoutMs));
  try (Socket socket = new Socket()) {
   socket.connect(new InetSocketAddress(host, port), ms);
   return true;
  } catch (Throwable ignored) {
   return false;
  }
 }

 /**
  * Probes an open local TCP port with a standard ADB A_CNXN packet and validates the 24-byte reply
  * header magic ({@code magic == ~command}). Returns {@code "STLS"}, {@code "AUTH"}, or {@code "CNXN"}
  * if this port is an active ADB daemon, or {@code null} for any non-ADB service.
  */
 static String probeAdbProtocol(String host, int port, int timeoutMs) {
  if (port < 1024 || port > 65535 || !isOwnLocalHost(host)) return null;
  int ms = Math.max(100, Math.min(2500, timeoutMs));
  try (Socket socket = new Socket()) {
   socket.setTcpNoDelay(true);
   socket.connect(new InetSocketAddress(host, port), ms);
   socket.setSoTimeout(ms);
   OutputStream out = socket.getOutputStream();
   out.write(buildAdbConnectProbePacket());
   out.flush();
   InputStream in = socket.getInputStream();
   long readDeadlineNanos = System.nanoTime() + ms * 1_000_000L;
   byte[] header = new byte[24];
   int read = 0;
   while (read < header.length) {
    long remainMs = (readDeadlineNanos - System.nanoTime()) / 1_000_000L;
    if (remainMs <= 0L) return null;
    socket.setSoTimeout((int) Math.max(1L, Math.min(ms, remainMs)));
    int n = in.read(header, read, header.length - read);
    if (n < 0) return null;
    read += n;
   }
   ByteBuffer bb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
   int cmd = bb.getInt(0);
   int magic = bb.getInt(20);
   if ((cmd ^ 0xFFFFFFFF) != magic) return null;
   if (cmd == A_STLS) return "STLS";
   if (cmd == A_AUTH) return "AUTH";
   if (cmd == A_CNXN) return "CNXN";
   return null;
  } catch (Throwable ignored) {
   return null;
  }
 }

 /**
  * Scans the given port ranges on a single strictly local host using a bounded NIO {@link Selector}.
  * Stops immediately upon finding a port that passes {@link #probeAdbProtocol}.
  */
 static Endpoint scanHostRanges(
   String host,
   List<int[]> ranges,
   int maxInFlight,
   int connectTimeoutMs,
   int probeTimeoutMs,
   long maxDurationMs,
   BooleanSupplier cancelled
 ) {
  if (!isOwnLocalHost(host) || ranges == null || ranges.isEmpty()) return null;
  int limit = Math.max(4, Math.min(64, maxInFlight));
  long connectTimeoutNanos = Math.max(50L, connectTimeoutMs) * 1_000_000L;
  long scanDeadlineNanos = System.nanoTime() + Math.max(500L, maxDurationMs) * 1_000_000L;

  Selector selector = null;
  List<SelectionKey> tracked = new ArrayList<>(limit + 8);
  try {
   selector = Selector.open();
   int rangeIdx = 0;
   int nextPort = Math.max(1024, ranges.get(0)[0]);
   int rangeEnd = Math.min(65535, ranges.get(0)[1]);
   List<Integer> openCandidates = new ArrayList<>(8);

   while (true) {
    if (isCancelled(cancelled) || System.nanoTime() >= scanDeadlineNanos) return null;

    // 1. Refill non-blocking connect slots up to bounded FD limit.
    while (tracked.size() < limit && rangeIdx < ranges.size() && openCandidates.isEmpty()) {
     if (isCancelled(cancelled) || System.nanoTime() >= scanDeadlineNanos) return null;
     if (nextPort > rangeEnd) {
      rangeIdx++;
      if (rangeIdx >= ranges.size()) break;
      nextPort = Math.max(1024, ranges.get(rangeIdx)[0]);
      rangeEnd = Math.min(65535, ranges.get(rangeIdx)[1]);
      continue;
     }
     int port = nextPort++;
     if (port < 1024 || port > 65535) continue;
     SocketChannel ch = null;
     try {
      ch = SocketChannel.open();
      ch.configureBlocking(false);
      if (ch.connect(new InetSocketAddress(host, port))) {
       closeQuietly(ch);
       openCandidates.add(port);
      } else {
       SelectionKey key = ch.register(selector, SelectionKey.OP_CONNECT, new Pending(port, System.nanoTime() + connectTimeoutNanos));
       tracked.add(key);
      }
     } catch (Throwable refusedOrUnreachable) {
      closeQuietly(ch);
     }
    }

    // 2. Immediately verify any synchronously connected open ports before continuing scan.
    if (!openCandidates.isEmpty()) {
     Endpoint found = probeCandidates(host, openCandidates, probeTimeoutMs, cancelled);
     openCandidates.clear();
     if (found != null) return found;
    }

    if (tracked.isEmpty()) {
     if (rangeIdx >= ranges.size()) return null;
     continue;
    }

    // 3. Wait briefly for loopback connect completions / instant kernel RSTs.
    selector.select(20L);
    Set<SelectionKey> ready = selector.selectedKeys();
    Iterator<SelectionKey> it = ready.iterator();
    while (it.hasNext()) {
     SelectionKey key = it.next();
     it.remove();
     Pending p = (Pending) key.attachment();
     SocketChannel ch = (SocketChannel) key.channel();
     try {
      if (key.isValid() && key.isConnectable() && ch.finishConnect()) {
       openCandidates.add(p.port);
      }
     } catch (IOException ignored) {
     } finally {
      key.cancel();
      closeQuietly(ch);
      tracked.remove(key);
     }
    }

    // 4. Evict any timed-out connect attempts so a packet-dropping firewall can never stall the scan.
    long now = System.nanoTime();
    for (int i = tracked.size() - 1; i >= 0; i--) {
     SelectionKey key = tracked.get(i);
     Pending p = (Pending) key.attachment();
     if (!key.isValid() || now >= p.deadlineNanos) {
      key.cancel();
      closeQuietly((SocketChannel) key.channel());
      tracked.remove(i);
     }
    }

    // 5. Verify any newly connected ports with ADB A_CNXN handshake.
    if (!openCandidates.isEmpty()) {
     Endpoint found = probeCandidates(host, openCandidates, probeTimeoutMs, cancelled);
     openCandidates.clear();
     if (found != null) return found;
    }
   }
  } catch (Throwable ignored) {
   return null;
  } finally {
   for (SelectionKey key : tracked) {
    try { key.cancel(); } catch (Throwable ignored) {}
    try { closeQuietly((SocketChannel) key.channel()); } catch (Throwable ignored) {}
   }
   tracked.clear();
   if (selector != null) {
    try { selector.close(); } catch (Throwable ignored) {}
   }
  }
 }

 static final int MAX_SCAN_HOSTS = 4;

 /** Returns true for RFC1918 private LAN IPv4 addresses (typical Wi-Fi wlan0 interfaces). */
 static boolean isPrivateIpv4(String ip) {
  if (ip == null) return false;
  if (ip.startsWith("192.168.") || ip.startsWith("10.")) return true;
  if (ip.startsWith("172.")) {
   String[] parts = ip.split("\\.");
   if (parts.length == 4) {
    try {
     int second = Integer.parseInt(parts[1]);
     return second >= 16 && second <= 31;
    } catch (NumberFormatException ignored) {}
   }
  }
  return false;
 }

 /**
  * Orders strictly local scan hosts: {@code 127.0.0.1} first, then up to {@code MAX_SCAN_HOSTS - 1}
  * verified own IPv4 addresses with private Wi-Fi/LAN RFC1918 addresses prioritized ahead of cellular/VPN.
  */
 static List<String> selectScanHosts(List<String> candidateHosts) {
  LinkedHashSet<String> preferred = new LinkedHashSet<>();
  LinkedHashSet<String> others = new LinkedHashSet<>();
  preferred.add("127.0.0.1");
  if (candidateHosts != null) {
   for (String h : candidateHosts) {
    if (h == null) continue;
    String trimmed = h.trim();
    if ("127.0.0.1".equals(trimmed)) continue;
    if (trimmed.matches("[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+") && isOwnLocalHost(trimmed)) {
     if (isPrivateIpv4(trimmed)) preferred.add(trimmed);
     else others.add(trimmed);
    }
   }
  }
  List<String> out = new ArrayList<>(MAX_SCAN_HOSTS);
  for (String h : preferred) {
   if (out.size() >= MAX_SCAN_HOSTS) break;
   out.add(h);
  }
  for (String h : others) {
   if (out.size() >= MAX_SCAN_HOSTS) break;
   out.add(h);
  }
  return out;
 }

 /**
  * Scans strictly this phone's loopback ({@code 127.0.0.1}) first, then verified own local IPv4
  * addresses (prioritizing Wi-Fi RFC1918) if loopback yields no ADB daemon.
  */
 static Endpoint scanLocalDevice(List<String> candidateHosts, long maxDurationMs, BooleanSupplier cancelled) {
  List<String> hosts = selectScanHosts(candidateHosts);
  List<int[]> ranges = buildPortRanges(readEphemeralRange());
  long totalBudget = Math.max(1500L, maxDurationMs);
  long deadline = System.nanoTime() + totalBudget * 1_000_000L;
  int totalHosts = hosts.size();
  for (int idx = 0; idx < totalHosts; idx++) {
   String host = hosts.get(idx);
   if (isCancelled(cancelled)) return null;
   long remainingMs = (deadline - System.nanoTime()) / 1_000_000L;
   if (remainingMs < 400L) return null;
   int hostsLeft = totalHosts - idx;
   long sliceMs;
   if (hostsLeft == 1) {
    sliceMs = remainingMs;
   } else if (idx == 0) {
    sliceMs = Math.max(1000L, (remainingMs * 6L) / 10L);
   } else {
    sliceMs = Math.max(600L, remainingMs / hostsLeft);
   }
   Endpoint ep = scanHostRanges(
     host,
     ranges,
     DEFAULT_MAX_IN_FLIGHT,
     DEFAULT_CONNECT_TIMEOUT_MS,
     DEFAULT_PROBE_TIMEOUT_MS,
     sliceMs,
     cancelled
   );
   if (ep != null) return ep;
  }
  return null;
 }

 private static Endpoint probeCandidates(String host, List<Integer> ports, int probeTimeoutMs, BooleanSupplier cancelled) {
  for (int port : ports) {
   if (isCancelled(cancelled)) return null;
   String proto = probeAdbProtocol(host, port, probeTimeoutMs);
   if (proto != null) {
    return new Endpoint(host, port, proto);
   }
  }
  return null;
 }

 private static boolean isCancelled(BooleanSupplier cancelled) {
  return cancelled != null && cancelled.getAsBoolean();
 }

 private static void closeQuietly(SocketChannel ch) {
  if (ch != null) {
   try { ch.close(); } catch (Throwable ignored) {}
  }
 }
}

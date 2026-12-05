package com.stellasora.viethoa.localadb;

import org.junit.Test;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.Assert.*;

/**
 * Pure-JVM tests for Android v2.2.1 Local ADB discovery hardening:
 * - LocalAdbPortScanner NIO Selector loopback discovery + ADB A_CNXN/A_STLS/A_AUTH wire verification
 * - Strict localhost-only guard (external IPs rejected)
 * - Ephemeral port range parsing & ordering
 * - Non-ADB local HTTP server ignored cleanly (zero false positives)
 * - PairingDiscovery service type normalization
 */
public class LocalAdbPortScannerTest {

 private static byte[] buildReplyHeader(int cmd, int magicOverride) {
  ByteBuffer bb = ByteBuffer.allocate(24).order(ByteOrder.LITTLE_ENDIAN);
  bb.putInt(cmd);
  bb.putInt(0x01000000);
  bb.putInt(0);
  bb.putInt(0);
  bb.putInt(0);
  bb.putInt(magicOverride);
  return bb.array();
 }

 private static ServerSocket startMockServer(byte[] responseBytes, boolean requireValidCnxn) throws IOException {
  ServerSocket server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
  Thread t = new Thread(() -> {
   while (!server.isClosed()) {
    try (Socket s = server.accept()) {
     s.setSoTimeout(1000);
     InputStream in = s.getInputStream();
     if (requireValidCnxn) {
      byte[] req = new byte[31];
      int got = 0;
      while (got < req.length) {
       int n = in.read(req, got, req.length - got);
       if (n < 0) break;
       got += n;
      }
      if (got < 24) continue;
      ByteBuffer reqBb = ByteBuffer.wrap(req).order(ByteOrder.LITTLE_ENDIAN);
      int cmd = reqBb.getInt(0);
      int magic = reqBb.getInt(20);
      if (cmd != LocalAdbPortScanner.A_CNXN || magic != (cmd ^ 0xFFFFFFFF)) continue;
     }
     OutputStream out = s.getOutputStream();
     out.write(responseBytes);
     out.flush();
    } catch (IOException ignored) {}
   }
  }, "mock-adb-test-server");
  t.setDaemon(true);
  t.start();
  return server;
 }

 @Test
 public void testAdbConnectProbePacketFormat() {
  byte[] pkt = LocalAdbPortScanner.buildAdbConnectProbePacket();
  assertEquals(31, pkt.length);
  ByteBuffer bb = ByteBuffer.wrap(pkt).order(ByteOrder.LITTLE_ENDIAN);
  assertEquals(LocalAdbPortScanner.A_CNXN, bb.getInt(0));
  assertEquals(LocalAdbPortScanner.A_VERSION, bb.getInt(4));
  assertEquals(LocalAdbPortScanner.MAX_PAYLOAD, bb.getInt(8));
  assertEquals(7, bb.getInt(12));
  assertEquals('h' + 'o' + 's' + 't' + ':' + ':' + 0, bb.getInt(16));
  assertEquals(LocalAdbPortScanner.A_CNXN ^ 0xFFFFFFFF, bb.getInt(20));
  assertEquals("host::\0", new String(pkt, 24, 7, StandardCharsets.US_ASCII));
 }

 @Test
 public void testEphemeralRangeParsingAndOrdering() {
  assertArrayEquals(new int[]{32768, 60999}, LocalAdbPortScanner.parseEphemeralRangeText("32768\t60999\n"));
  assertArrayEquals(new int[]{35000, 50000}, LocalAdbPortScanner.parseEphemeralRangeText("  35000   50000 "));
  assertArrayEquals(new int[]{32768, 60999}, LocalAdbPortScanner.parseEphemeralRangeText("bad input"));
  assertArrayEquals(new int[]{32768, 60999}, LocalAdbPortScanner.parseEphemeralRangeText("60000 32000"));
  assertArrayEquals(new int[]{32768, 60999}, LocalAdbPortScanner.parseEphemeralRangeText(null));

  List<int[]> ranges = LocalAdbPortScanner.buildPortRanges(new int[]{32768, 60999});
  assertEquals(4, ranges.size());
  assertArrayEquals(new int[]{32768, 60999}, ranges.get(0));
  assertArrayEquals(new int[]{30000, 32767}, ranges.get(1));
  assertArrayEquals(new int[]{61000, 65535}, ranges.get(2));
  assertArrayEquals(new int[]{5555, 5555}, ranges.get(3));
 }

 @Test
 public void testOwnLocalHostStrictGuardRejectsExternalIps() {
  assertTrue(LocalAdbPortScanner.isOwnLocalHost("127.0.0.1"));
  assertTrue(LocalAdbPortScanner.isOwnLocalHost("localhost"));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost("8.8.8.8"));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost("1.1.1.1"));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost("0.0.0.0"));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost("example.com"));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost(""));
  assertFalse(LocalAdbPortScanner.isOwnLocalHost(null));
 }

 @Test
 public void testProbeAndScanDistinguishesAdbStlsFromNonAdbServer() throws Exception {
  byte[] stlsReply = buildReplyHeader(LocalAdbPortScanner.A_STLS, LocalAdbPortScanner.A_STLS ^ 0xFFFFFFFF);
  byte[] httpReply = "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n".getBytes(StandardCharsets.US_ASCII);
  byte[] badMagicReply = buildReplyHeader(LocalAdbPortScanner.A_STLS, 0x12345678);

  try (
    ServerSocket httpServer = startMockServer(httpReply, false);
    ServerSocket badMagicServer = startMockServer(badMagicReply, false);
    ServerSocket adbStlsServer = startMockServer(stlsReply, true)
  ) {
   int httpPort = httpServer.getLocalPort();
   int badPort = badMagicServer.getLocalPort();
   int adbPort = adbStlsServer.getLocalPort();

   assertNull("HTTP server must be rejected", LocalAdbPortScanner.probeAdbProtocol("127.0.0.1", httpPort, 400));
   assertNull("Invalid ADB magic must be rejected", LocalAdbPortScanner.probeAdbProtocol("127.0.0.1", badPort, 400));
   assertEquals("STLS", LocalAdbPortScanner.probeAdbProtocol("127.0.0.1", adbPort, 400));
   assertTrue(LocalAdbPortScanner.isTcpOpen("127.0.0.1", adbPort, 400));

   // Scan a window around all 3 servers and verify ONLY the ADB STLS port is returned
   int lo = Math.max(1024, Math.min(Math.min(httpPort, badPort), adbPort) - 4);
   int hi = Math.min(65535, Math.max(Math.max(httpPort, badPort), adbPort) + 4);
   // Keep scan narrow if OS handed out distant ephemeral ports by passing discrete ranges
   List<int[]> ranges = java.util.Arrays.asList(
     new int[]{Math.max(1024, httpPort - 2), Math.min(65535, httpPort + 2)},
     new int[]{Math.max(1024, badPort - 2), Math.min(65535, badPort + 2)},
     new int[]{Math.max(1024, adbPort - 2), Math.min(65535, adbPort + 2)}
   );
   assertTrue(hi >= lo);

   LocalAdbPortScanner.Endpoint found = LocalAdbPortScanner.scanHostRanges(
     "127.0.0.1", ranges, 16, 200, 400, 5000L, () -> false
   );
   assertNotNull("Scanner must discover the mock ADB STLS server", found);
   assertEquals("127.0.0.1", found.host);
   assertEquals(adbPort, found.port);
   assertEquals("STLS", found.protocol);

   // Cancelled scan exits immediately with null
   AtomicBoolean cancelled = new AtomicBoolean(true);
   assertNull(LocalAdbPortScanner.scanHostRanges("127.0.0.1", ranges, 16, 200, 400, 5000L, cancelled::get));

   // External host is strictly refused even if passed directly
   assertNull(LocalAdbPortScanner.scanHostRanges("8.8.8.8", Collections.singletonList(new int[]{5555, 5555}), 8, 100, 100, 500L, () -> false));
  }
 }

 @Test
 public void testPairingDiscoveryServiceTypeNormalization() {
  assertEquals("_adb-tls-connect._tcp", PairingDiscovery.normalizeServiceType("_adb-tls-connect._tcp."));
  assertEquals("_adb-tls-connect._tcp", PairingDiscovery.normalizeServiceType(" _adb-tls-connect._tcp.. "));
  assertEquals("_adb-tls-pairing._tcp", PairingDiscovery.normalizeServiceType("_adb-tls-pairing._tcp."));
  assertEquals("_adb-tls-pairing._tcp", PairingDiscovery.normalizeServiceType("_adb-tls-pairing._tcp"));
  assertEquals("", PairingDiscovery.normalizeServiceType(null));
 }

 @Test
 public void testProbeEnforcesCumulativeReadDeadlineAgainstTricklingServer() throws Exception {
  try (ServerSocket trickle = new ServerSocket(0, 4, InetAddress.getByName("127.0.0.1"))) {
   Thread t = new Thread(() -> {
    try (Socket s = trickle.accept()) {
     OutputStream out = s.getOutputStream();
     for (int i = 0; i < 24; i++) {
      out.write(0x41);
      out.flush();
      Thread.sleep(60L);
     }
    } catch (Throwable ignored) {}
   }, "trickle-server");
   t.setDaemon(true);
   t.start();

   long startMs = System.nanoTime() / 1_000_000L;
   String res = LocalAdbPortScanner.probeAdbProtocol("127.0.0.1", trickle.getLocalPort(), 250);
   long elapsedMs = (System.nanoTime() / 1_000_000L) - startMs;
   assertNull("Trickling non-ADB server must time out cleanly", res);
   assertTrue("Cumulative deadline must prevent 24x stalls (elapsed=" + elapsedMs + "ms)", elapsedMs < 900L);
  }
 }

 @Test
 public void testPrivateIpv4AndScanHostSelectionGuard() {
  assertTrue(LocalAdbPortScanner.isPrivateIpv4("192.168.1.25"));
  assertTrue(LocalAdbPortScanner.isPrivateIpv4("10.0.0.2"));
  assertTrue(LocalAdbPortScanner.isPrivateIpv4("172.16.0.1"));
  assertTrue(LocalAdbPortScanner.isPrivateIpv4("172.31.255.1"));
  assertFalse(LocalAdbPortScanner.isPrivateIpv4("172.15.0.1"));
  assertFalse(LocalAdbPortScanner.isPrivateIpv4("172.32.0.1"));
  assertFalse(LocalAdbPortScanner.isPrivateIpv4("8.8.8.8"));
  assertFalse(LocalAdbPortScanner.isPrivateIpv4(null));

  // External IPs are always filtered out, leaving 127.0.0.1 first
  List<String> selected = LocalAdbPortScanner.selectScanHosts(
    java.util.Arrays.asList("8.8.8.8", "1.1.1.1", "127.0.0.1", "203.0.113.5")
  );
  assertEquals(Collections.singletonList("127.0.0.1"), selected);
 }

 @Test
 public void testErrorCatalogClassifiesMdnsFailure() {
  assertEquals("E-ADB-MDNS", ErrorCatalog.classifyText("Chưa tự tìm thấy cổng Gỡ lỗi không dây"));
  assertEquals("E-ADB-MDNS", ErrorCatalog.classifyText("Không tìm thấy cổng kết nối qua mDNS lẫn quét cục bộ"));
  assertEquals("E-ADB-MDNS", ErrorCatalog.classifyText("mDNS không khả dụng; chuyển ngay sang quét cục bộ"));
  assertTrue(ErrorCatalog.known("E-ADB-MDNS"));
 }
}

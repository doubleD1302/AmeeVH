package com.stellasora.viethoa.localadb;
import android.content.*;
import android.net.nsd.*;
import android.net.wifi.WifiManager;
import android.os.*;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Same-device mDNS discovery supporting Android 11–16 (API 30–36):
 * - Normalizes DNS-SD service type without trailing dot (matching AOSP NsdManager & libadb AdbMdns).
 * - Uses NsdManager.registerServiceInfoCallback on Android 14+ (API 34+), with automatic fallback
 *   to legacy resolveService if callback registration fails or stalls on OEM ROMs (HONOR/MagicOS, etc.).
 * - If resolved host addresses fail interface matching (e.g. IPv6 privacy/scoped address or VPN),
 *   safely verifies whether 127.0.0.1:<port> is listening locally on this phone before rejecting.
 */
final class PairingDiscovery implements AutoCloseable {
 interface Callback { void found(String host, int port); void failed(String message); }

 private static final long MODERN_FALLBACK_WATCHDOG_MS = 2500L;

 private final Context appCtx;
 private final NsdManager manager;
 private final Handler main = new Handler(Looper.getMainLooper());
 private final ExecutorService probeExec = Executors.newSingleThreadExecutor();
 private final ArrayDeque<NsdServiceInfo> queue = new ArrayDeque<>();
 private final List<Object> activeCallbacks = new ArrayList<>();
 private final Set<String> seenServices = new HashSet<>();
 private final Set<String> resolvedServices = new HashSet<>();
 private final Set<String> fallbackScheduled = new HashSet<>();
 private final Callback callback;
 private final String type;
 private final boolean isConnectService;
 private NsdManager.DiscoveryListener listener;
 private WifiManager.MulticastLock lock;
 private volatile boolean closed;
 private boolean resolving;
 private String lastDeliveredHost = "";
 private int lastDeliveredPort = 0;
 private Runnable timeout;

 static String normalizeServiceType(String raw) {
  if (raw == null) return "";
  String s = raw.trim();
  while (s.endsWith(".")) s = s.substring(0, s.length() - 1);
  return s;
 }

 PairingDiscovery(Context context, String serviceType, Callback cb) {
  appCtx = context.getApplicationContext();
  manager = (NsdManager) appCtx.getSystemService(Context.NSD_SERVICE);
  type = normalizeServiceType(serviceType);
  isConnectService = type.contains("connect");
  callback = cb;
  try {
   WifiManager wifi = (WifiManager) appCtx.getSystemService(Context.WIFI_SERVICE);
   if (wifi != null) {
    lock = wifi.createMulticastLock("StellaSora-mDNS");
    lock.setReferenceCounted(false);
    lock.acquire();
   }
  } catch (Exception ignored) {}
 }

 void start() {
  if (manager == null) {
   main.post(() -> {
    if (!closed) callback.failed("Thiết bị không hỗ trợ dò cổng mDNS. Hãy dùng mục Kết nối thủ công.");
    close();
   });
   return;
  }
  listener = new NsdManager.DiscoveryListener() {
   @Override public void onDiscoveryStarted(String t) {}
   @Override public void onDiscoveryStopped(String t) {}
   @Override public void onStopDiscoveryFailed(String t, int e) {}
   @Override public void onServiceLost(NsdServiceInfo s) {
    if (s == null) return;
    final String lostName = s.getServiceName() == null ? "" : s.getServiceName();
    main.post(() -> {
     seenServices.remove(lostName);
     resolvedServices.remove(lostName);
     fallbackScheduled.remove(lostName);
    });
   }
   @Override public void onStartDiscoveryFailed(String t, int e) {
    DiagnosticLog.log(appCtx, "mdns", "discoverServices thất bại (" + type + ", mã " + e + ").");
    main.post(() -> {
     if (!closed) callback.failed("Không dò được cổng mDNS (mã " + e + "). Có thể nhập cổng thủ công.");
     close();
    });
   }
   @Override public void onServiceFound(NsdServiceInfo service) {
    if (closed || service == null) return;
    main.post(() -> {
     if (closed) return;
     String name = service.getServiceName() == null ? "" : service.getServiceName();
     if (!seenServices.add(name)) return;
     DiagnosticLog.log(appCtx, "mdns", "Phát hiện dịch vụ mDNS (" + type + "), đang phân giải.");
     if (Build.VERSION.SDK_INT >= 34) {
      resolveModern(service, name);
     } else {
      enqueueLegacy(service);
     }
    });
   }
  };
  try {
   manager.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, listener);
   timeout = () -> {
    if (!closed) callback.failed("Chưa tìm thấy cổng trong 60 giây. Hãy kiểm tra Wi-Fi, mở đúng màn hình Gỡ lỗi không dây hoặc nhập cổng thủ công.");
    close();
   };
   main.postDelayed(timeout, 60000);
  } catch (Exception e) {
   DiagnosticLog.log(appCtx, "mdns", "Lỗi khởi chạy mDNS (" + type + "): " + Store.cleanError(e));
   callback.failed("Không dùng được mDNS trên máy này. Hãy nhập cổng thủ công.");
   close();
  }
 }

 private void enqueueLegacy(NsdServiceInfo service) {
  if (closed || service == null) return;
  for (NsdServiceInfo pending : queue) {
   if (Objects.equals(pending.getServiceName(), service.getServiceName())) return;
  }
  queue.addLast(service);
  resolveNext();
 }

 private void deliverIfValid(String serviceName, String host, int port) {
  if (closed) return;
  try {
   String canonical = AdbClient.ownHost(host);
   int validPort = AdbClient.port(port);
   if (serviceName != null && !serviceName.isEmpty()) resolvedServices.add(serviceName);
   if (canonical.equals(lastDeliveredHost) && validPort == lastDeliveredPort) return;
   lastDeliveredHost = canonical;
   lastDeliveredPort = validPort;
   callback.found(canonical, validPort);
  } catch (Exception ignored) {}
 }

 private void handleResolvedInfo(String serviceName, NsdServiceInfo info) {
  if (closed || info == null) return;
  int rawPort = info.getPort();
  if (rawPort < 1024 || rawPort > 65535) return;
  String matched = pickOwnHost(info);
  if (matched != null) {
   deliverIfValid(serviceName, matched, rawPort);
   return;
  }
  // OEM ROMs (e.g. IPv6 privacy/scoped addresses or VPN-wrapped wlan) may return an address that
  // NetworkInterface.getByInetAddress() misses. Confirm strictly on 127.0.0.1 before accepting.
  final int candidatePort = rawPort;
  try {
   probeExec.execute(() -> {
    if (closed) return;
    boolean localOk = isConnectService
      ? (LocalAdbPortScanner.probeAdbProtocol("127.0.0.1", candidatePort, 400) != null)
      : LocalAdbPortScanner.isTcpOpen("127.0.0.1", candidatePort, 400);
    if (localOk && !closed) {
     DiagnosticLog.log(appCtx, "mdns", "Xác nhận cổng mDNS hợp lệ trên loopback 127.0.0.1 (" + type + ").");
     main.post(() -> deliverIfValid(serviceName, "127.0.0.1", candidatePort));
    }
   });
  } catch (Throwable ignored) {}
 }

 @SuppressWarnings("NewApi")
 private void resolveModern(NsdServiceInfo service, String serviceName) {
  if (closed || manager == null) return;
  try {
   NsdManager.ServiceInfoCallback cb = new NsdManager.ServiceInfoCallback() {
    @Override public void onServiceInfoCallbackRegistrationFailed(int errorCode) {
     DiagnosticLog.log(appCtx, "mdns", "registerServiceInfoCallback lỗi (" + type + ", mã " + errorCode + "); chuyển sang resolveLegacy.");
     main.post(() -> {
      if (!closed && !resolvedServices.contains(serviceName)) {
       enqueueLegacy(service);
      }
     });
    }
    @Override public void onServiceUpdated(NsdServiceInfo info) {
     main.post(() -> handleResolvedInfo(serviceName, info));
    }
    @Override public void onServiceLost() {}
    @Override public void onServiceInfoCallbackUnregistered() {}
   };
   activeCallbacks.add(cb);
   manager.registerServiceInfoCallback(service, main::post, cb);
   if (fallbackScheduled.add(serviceName)) {
    main.postDelayed(() -> {
     if (!closed && !resolvedServices.contains(serviceName)) {
      DiagnosticLog.log(appCtx, "mdns", "Callback mDNS chậm sau 2.5s (" + type + "); thử thêm resolveLegacy.");
      enqueueLegacy(service);
     }
    }, MODERN_FALLBACK_WATCHDOG_MS);
   }
  } catch (Throwable ignored) {
   // Fall back to legacy resolveService if OEM Android 14/15 ROM breaks callback API
   DiagnosticLog.log(appCtx, "mdns", "registerServiceInfoCallback ngoại lệ (" + type + "); dùng resolveLegacy.");
   enqueueLegacy(service);
  }
 }

 @SuppressWarnings("NewApi")
 private static String pickOwnHost(NsdServiceInfo info) {
  List<InetAddress> addrs = new ArrayList<>();
  try {
   if (Build.VERSION.SDK_INT >= 34) {
    List<InetAddress> list = info.getHostAddresses();
    if (list != null) addrs.addAll(list);
   }
  } catch (Throwable ignored) {}
  if (addrs.isEmpty() && info.getHost() != null) addrs.add(info.getHost());
  // Prefer IPv4 own address first, then loopback/IPv6 own address
  for (InetAddress a : addrs) {
   if (a instanceof Inet4Address) {
    try { return AdbClient.ownHost(a.getHostAddress()); } catch (Exception ignored) {}
   }
  }
  for (InetAddress a : addrs) {
   try { return AdbClient.ownHost(a.getHostAddress()); } catch (Exception ignored) {}
  }
  return null;
 }

 @SuppressWarnings("deprecation")
 private void resolveNext() {
  if (closed || resolving || manager == null) return;
  NsdServiceInfo next = queue.pollFirst();
  if (next == null) return;
  resolving = true;
  resolveLegacy(next, false);
 }

 @SuppressWarnings("deprecation")
 private void resolveLegacy(NsdServiceInfo target, boolean retried) {
  if (closed || manager == null) { resolving = false; return; }
  final String name = target.getServiceName() == null ? "" : target.getServiceName();
  try {
   manager.resolveService(target, new NsdManager.ResolveListener() {
    @Override public void onResolveFailed(NsdServiceInfo s, int e) {
     main.post(() -> {
      if (!closed && !retried && e == NsdManager.FAILURE_ALREADY_ACTIVE) {
       main.postDelayed(() -> resolveLegacy(target, true), 350);
       return;
      }
      DiagnosticLog.log(appCtx, "mdns", "resolveLegacy thất bại (" + type + ", mã " + e + ").");
      resolving = false;
      resolveNext();
     });
    }
    @Override public void onServiceResolved(NsdServiceInfo s) {
     main.post(() -> {
      resolving = false;
      if (closed) return;
      if (s != null) {
       handleResolvedInfo(name, s);
       if (closed) return;
      }
      resolveNext();
     });
    }
   });
  } catch (Exception e) {
   resolving = false;
   resolveNext();
  }
 }

 @SuppressWarnings("NewApi")
 @Override public void close() {
  if (closed) return;
  closed = true;
  probeExec.shutdownNow();
  main.post(() -> {
   queue.clear();
   seenServices.clear();
   resolvedServices.clear();
   fallbackScheduled.clear();
   if (Build.VERSION.SDK_INT >= 34 && manager != null) {
    for (Object obj : activeCallbacks) {
     try { manager.unregisterServiceInfoCallback((NsdManager.ServiceInfoCallback) obj); } catch (Throwable ignored) {}
    }
   }
   activeCallbacks.clear();
  });
  if (timeout != null) main.removeCallbacks(timeout);
  if (listener != null && manager != null) {
   try { manager.stopServiceDiscovery(listener); } catch (Exception ignored) {}
  }
  if (lock != null && lock.isHeld()) {
   try { lock.release(); } catch (Exception ignored) {}
  }
 }
}

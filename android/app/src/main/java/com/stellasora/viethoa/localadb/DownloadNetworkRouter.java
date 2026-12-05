package com.stellasora.viethoa.localadb;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import java.io.EOFException;
import java.io.IOException;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketException;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLHandshakeException;

/**
 * Per-download HTTP network router allowing flexible Wi-Fi / 4G-5G resource downloads while keeping
 * Local ADB bound untouched to loopback / local Wi-Fi.
 *
 * <p>Never calls {@code bindProcessToNetwork}: instead binds individual {@link HttpURLConnection}
 * streams via {@link Network#openConnection(URL)} and always releases its {@link ConnectivityManager.NetworkCallback}
 * on {@link Session#close()}.
 */
final class DownloadNetworkRouter {
 private static final int CELLULAR_REQUEST_TIMEOUT_MS = 4500;

 interface ConnectionOpener {
  HttpURLConnection open(URL url) throws IOException;
 }

 static final class Session implements AutoCloseable {
  final ConnectionOpener opener;
  final String routeLabel;
  final boolean cellularBound;
  private final ConnectivityManager cm;
  private final ConnectivityManager.NetworkCallback callback;
  private final AtomicBoolean closed = new AtomicBoolean(false);

  Session(ConnectionOpener opener, String routeLabel, boolean cellularBound,
    ConnectivityManager cm, ConnectivityManager.NetworkCallback callback) {
   this.opener = opener;
   this.routeLabel = routeLabel;
   this.cellularBound = cellularBound;
   this.cm = cm;
   this.callback = callback;
  }

  @Override public void close() {
   if (closed.compareAndSet(false, true) && cm != null && callback != null) {
    try {
     cm.unregisterNetworkCallback(callback);
    } catch (Throwable ignored) {}
   }
  }
 }

 private DownloadNetworkRouter() {}

 /** Pure-JVM friendly byte formatter (KB / MB). */
 static String formatBytes(long bytes) {
  if (bytes < 0L) return "0 MB";
  if (bytes < 1024L * 1024L) {
   return Math.max(1L, bytes / 1024L) + " KB";
  }
  return String.format(Locale.ROOT, "%.1f MB", bytes / (1024.0 * 1024.0));
 }

 /** Pure-JVM label for download_network mode. */
 static String modeLabel(String mode) {
  String norm = Store.normalizeDownloadNetwork(mode);
  if ("cellular".equals(norm)) return "Ưu tiên 4G/5G";
  if ("wifi".equals(norm)) return "Chỉ Wi-Fi";
  return "Linh hoạt (Wi-Fi / 4G·5G)";
 }

 /** Returns true if an error is a weak-network / transient link failure suitable for 4G/5G fallback. */
 static boolean isTransientOrWeakNetworkError(Throwable e) {
  for (Throwable t = e; t != null; t = t.getCause()) {
   if (t instanceof StellaException) {
    String code = ((StellaException) t).code;
    if ("E-NET-TIMEOUT".equals(code) || "E-NET-RESET".equals(code) || "E-NET-DNS".equals(code)
      || "E-NET-REFUSED".equals(code) || "E-NET-CAPTIVE".equals(code) || "E-NET-TLS".equals(code)) {
     return true;
    }
    return false;
   }
   if (t instanceof SocketTimeoutException
     || t instanceof SocketException
     || t instanceof EOFException
     || t instanceof UnknownHostException
     || t instanceof ConnectException) {
    return true;
   }
   if (t instanceof SSLException && !(t instanceof SSLHandshakeException)) {
    return true;
   }
  }
  return false;
 }

 /** Describes the currently active Android transport for UI status display. */
 static String activeTransportLabel(Context c) {
  if (c == null) return "Mạng hiện tại";
  try {
   ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
   if (cm == null) return "Mạng hiện tại";
   Network active = cm.getActiveNetwork();
   if (active == null) return "Không có mạng";
   NetworkCapabilities nc = cm.getNetworkCapabilities(active);
   if (nc == null) return "Mạng hiện tại";
   if (nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return "Wi-Fi";
   if (nc.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return "4G/5G";
   if (nc.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) return "Mạng dây";
   if (nc.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return "VPN";
  } catch (Throwable ignored) {}
  return "Mạng hiện tại";
 }

 static boolean isActiveCellular(Context c) {
  if (c == null) return false;
  try {
   ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
   if (cm == null) return false;
   Network active = cm.getActiveNetwork();
   if (active == null) return false;
   NetworkCapabilities nc = cm.getNetworkCapabilities(active);
   return nc != null && nc.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
     && !nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
  } catch (Throwable ignored) {
   return false;
  }
 }

 static Network findValidatedWifiNetwork(Context c) {
  if (c == null) return null;
  try {
   ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
   if (cm == null) return null;
   boolean cellularActive = isActiveCellular(c);
   Network active = cm.getActiveNetwork();
   if (isUsableWifi(cm, active, cellularActive)) return active;
   Network[] all = cm.getAllNetworks();
   if (all != null) {
    for (Network n : all) {
     if (isUsableWifi(cm, n, cellularActive)) return n;
    }
   }
  } catch (Throwable ignored) {}
  return null;
 }

 private static boolean isUsableWifi(ConnectivityManager cm, Network n, boolean requireValidated) {
  if (cm == null || n == null) return false;
  NetworkCapabilities nc = cm.getNetworkCapabilities(n);
  if (nc == null) return false;
  if (!nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || nc.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
   return false;
  }
  if (!nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return false;
  return !requireValidated || nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
 }

 /**
  * Opens a download routing session.
  *
  * @param c Android context (may be null in pure-JVM tests)
  * @param rawMode configured {@code download_network} mode ({@code auto} | {@code cellular} | {@code wifi})
  * @param enforceWifiOnlyPolicy when true, enforces {@code E-DL-WIFI-ONLY} and binds strictly to a Wi-Fi {@link Network} so metered 4G/5G is never used
  * @param forceCellularFallback when true (in {@code auto} mode), requests {@code TRANSPORT_CELLULAR} even while Wi-Fi is connected
  */
 static Session open(Context c, String rawMode, boolean enforceWifiOnlyPolicy, boolean forceCellularFallback) throws Exception {
  String mode = Store.normalizeDownloadNetwork(rawMode);
  ConnectionOpener defaultOpener = url -> (HttpURLConnection) url.openConnection();
  if (c == null) {
   return new Session(defaultOpener, "Mạng hiện tại", false, null, null);
  }
  if (enforceWifiOnlyPolicy && "wifi".equals(mode)) {
   Network wifiNet = findValidatedWifiNetwork(c);
   if (wifiNet == null) {
    throw new StellaException(
      "E-DL-WIFI-ONLY",
      "Cài đặt đang chọn \"Chỉ tải qua Wi-Fi\", nhưng Wi-Fi hiện chưa bật hoặc không có Internet. Hãy nối Wi-Fi có mạng hoặc đổi sang \"Linh hoạt (Wi-Fi / 4G·5G)\" trong Cài đặt để tải bằng 4G/5G.",
      null
    );
   }
   final Network boundWifi = wifiNet;
   return new Session(url -> (HttpURLConnection) boundWifi.openConnection(url), "Wi-Fi", false, null, null);
  }
  boolean wantCellular = ("cellular".equals(mode) || forceCellularFallback) && !isActiveCellular(c);
  if (wantCellular) {
   Session cel = tryOpenCellularSession(c, forceCellularFallback ? "4G/5G (dự phòng)" : "4G/5G");
   if (cel != null) return cel;
  }
  return new Session(defaultOpener, activeTransportLabel(c), isActiveCellular(c), null, null);
 }

 private static Session tryOpenCellularSession(Context c, String label) {
  ConnectivityManager cm = null;
  ConnectivityManager.NetworkCallback cb = null;
  try {
   cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
   if (cm == null) return null;
   NetworkRequest req = new NetworkRequest.Builder()
     .addTransportType(NetworkCapabilities.TRANSPORT_CELLULAR)
     .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
     .build();
   AtomicReference<Network> acquired = new AtomicReference<>();
   CountDownLatch latch = new CountDownLatch(1);
   cb = new ConnectivityManager.NetworkCallback() {
    @Override public void onAvailable(Network network) {
     acquired.compareAndSet(null, network);
     latch.countDown();
    }
    @Override public void onUnavailable() {
     latch.countDown();
    }
   };
   cm.requestNetwork(req, cb, CELLULAR_REQUEST_TIMEOUT_MS);
   latch.await(CELLULAR_REQUEST_TIMEOUT_MS + 500L, TimeUnit.MILLISECONDS);
   Network net = acquired.get();
   if (net != null) {
    final Network boundNet = net;
    return new Session(
      url -> (HttpURLConnection) boundNet.openConnection(url),
      label,
      true,
      cm,
      cb
    );
   }
  } catch (InterruptedException ie) {
   Thread.currentThread().interrupt();
  } catch (Throwable ignored) {}
  if (cm != null && cb != null) {
   try { cm.unregisterNetworkCallback(cb); } catch (Throwable ignored) {}
  }
  return null;
 }
}

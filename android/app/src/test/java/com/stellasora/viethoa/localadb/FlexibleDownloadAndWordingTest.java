package com.stellasora.viethoa.localadb;

import android.content.ContextWrapper;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.EOFException;
import java.io.File;
import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.Normalizer;
import java.util.Arrays;

import static org.junit.Assert.*;

/**
 * Pure-JVM tests for Android Launcher v2.2.2:
 * - Flexible Wi-Fi / 4G-5G download_network config & DownloadNetworkRouter helpers
 * - Offline payload_cache readiness inspection (preload without Local ADB / Wi-Fi)
 * - ErrorCatalog E-DL-WIFI-ONLY & "Tạm gỡ VH" wording contract across Java & WebView UI
 */
public class FlexibleDownloadAndWordingTest {

 @Rule
 public TemporaryFolder tempFolder = new TemporaryFolder();

 private static String readUtf8(Path p) throws IOException {
  return new String(Files.readAllBytes(p), StandardCharsets.UTF_8);
 }

 private static Path locateAndroidRoot() {
  Path cwd = Paths.get("").toAbsolutePath().normalize();
  if (Files.isRegularFile(cwd.resolve("app/build.gradle"))) return cwd;
  if (Files.isRegularFile(cwd.resolve("build.gradle")) && Files.isDirectory(cwd.resolve("src/main"))) {
   return cwd.getParent();
  }
  if (Files.isRegularFile(cwd.resolve("android/app/build.gradle"))) {
   return cwd.resolve("android");
  }
  throw new AssertionError("Cannot locate android/ root from: " + cwd);
 }

 @Test
 public void testStoreDownloadNetworkDefaultsNormalizationAndValidation() throws Exception {
  JSONObject defs = Store.defaults();
  assertEquals("auto", defs.getString("download_network"));

  assertEquals("auto", Store.normalizeDownloadNetwork(null));
  assertEquals("auto", Store.normalizeDownloadNetwork(""));
  assertEquals("auto", Store.normalizeDownloadNetwork("auto"));
  assertEquals("auto", Store.normalizeDownloadNetwork("anything"));
  assertEquals("cellular", Store.normalizeDownloadNetwork("cellular"));
  assertEquals("cellular", Store.normalizeDownloadNetwork("5G"));
  assertEquals("cellular", Store.normalizeDownloadNetwork(" 4g "));
  assertEquals("wifi", Store.normalizeDownloadNetwork("WIFI"));

  // Valid configs pass validateConfig
  for (String mode : new String[]{"auto", "cellular", "wifi"}) {
   JSONObject cfg = Store.defaults().put("download_network", mode);
   Store.validateConfig(cfg);
  }
  // Legacy config without download_network passes validateConfig
  JSONObject legacy = Store.defaults();
  legacy.remove("download_network");
  Store.validateConfig(legacy);

  // Invalid download_network values fail with E-CONFIG-CHANNEL
  for (Object bad : new Object[]{"ethernet", "5G", "", 123, true}) {
   JSONObject invalid = Store.defaults().put("download_network", bad);
   try {
    Store.validateConfig(invalid);
    fail("Expected validateConfig to reject download_network=" + bad);
   } catch (StellaException ex) {
    assertEquals("E-CONFIG-CHANNEL", ex.code);
   }
  }

  // Disk persistence roundtrip via ContextWrapper
  final File filesDir = tempFolder.newFolder("cfg_files");
  ContextWrapper ctx = new ContextWrapper(null) {
   @Override public File getFilesDir() { return filesDir; }
  };
  assertEquals("auto", Store.downloadNetwork(ctx));
  File cfgFile = new File(filesDir, "config.json");
  Files.write(cfgFile.toPath(), Store.obj("repo", Store.REPO, "branch", "main").toString().getBytes(StandardCharsets.UTF_8));
  assertEquals("auto", Store.config(ctx).getString("download_network"));
  Files.write(cfgFile.toPath(), Store.obj("repo", Store.REPO, "branch", "main", "download_network", "5G").toString().getBytes(StandardCharsets.UTF_8));
  assertEquals("cellular", Store.config(ctx).getString("download_network"));
 }

 @Test
 public void testDownloadNetworkRouterHelpersAndErrorClassification() throws Exception {
  assertEquals("1 KB", DownloadNetworkRouter.formatBytes(100));
  assertEquals("512 KB", DownloadNetworkRouter.formatBytes(512 * 1024));
  assertEquals("1.0 MB", DownloadNetworkRouter.formatBytes(1024 * 1024));
  assertEquals("83.5 MB", DownloadNetworkRouter.formatBytes((long) (83.5 * 1024 * 1024)));

  assertEquals("Linh hoạt (Wi-Fi / 4G·5G)", DownloadNetworkRouter.modeLabel("auto"));
  assertEquals("Ưu tiên 4G/5G", DownloadNetworkRouter.modeLabel("cellular"));
  assertEquals("Chỉ Wi-Fi", DownloadNetworkRouter.modeLabel("wifi"));

  assertTrue(DownloadNetworkRouter.isTransientOrWeakNetworkError(new SocketTimeoutException("read timed out")));
  assertTrue(DownloadNetworkRouter.isTransientOrWeakNetworkError(new EOFException("early eof")));
  assertTrue(DownloadNetworkRouter.isTransientOrWeakNetworkError(new UnknownHostException("github.com")));
  assertTrue(DownloadNetworkRouter.isTransientOrWeakNetworkError(new ConnectException("refused")));
  assertTrue(DownloadNetworkRouter.isTransientOrWeakNetworkError(new StellaException("E-NET-TIMEOUT", "timeout", null)));
  assertFalse("Hard E-DL-WIFI-ONLY must never trigger cellular retry",
    DownloadNetworkRouter.isTransientOrWeakNetworkError(new StellaException("E-DL-WIFI-ONLY", "wifi only", null)));
  assertFalse("Hard E-DL-TIMEOUT deadline must not retry indefinitely",
    DownloadNetworkRouter.isTransientOrWeakNetworkError(new StellaException("E-DL-TIMEOUT", "deadline", null)));
  assertFalse("E-DL-VERIFY checksum mismatch must not retry as weak network",
    DownloadNetworkRouter.isTransientOrWeakNetworkError(new StellaException("E-DL-VERIFY", "bad sha", null)));

  // Null-context router returns safe default session
  try (DownloadNetworkRouter.Session s = DownloadNetworkRouter.open(null, "auto", true, false)) {
   assertNotNull(s.opener);
   assertFalse(s.cellularBound);
  }
 }

 @Test
 public void testInspectPayloadCacheReadinessAndPartialResumeDetection() throws Exception {
  File cacheDir = tempFolder.newFolder("payload_cache");
  String zipSha = "1".repeat(64);
  String dataSha = "2".repeat(64);
  String luaSha = "3".repeat(64);

  JSONObject manifest = Store.obj(
    "version", "2.2.0",
    "translation_variant", "default",
    "manifest_sha256", "9".repeat(64),
    "package_zip", Store.obj("size", 5000L, "sha256", zipSha, "url", "https://example.com/bundles.zip"),
    "files", new JSONArray()
      .put(Store.obj("path", "Persistent_Store/Tables/data.arcx", "size", 2000L, "sha256", dataSha, "url", "https://example.com/data.arcx"))
      .put(Store.obj("path", "Persistent_Store/Scripts/lua.arcx", "size", 3000L, "sha256", luaSha, "url", "https://example.com/lua.arcx"))
      .put(Store.obj("path", "Persistent_Store/AssetBundles/ui.unity3d", "size", 4000L, "sha256", "4".repeat(64)))
  );

  // 1. Empty cache -> ready=false, 3 blobs total (10000 bytes), 0 cached
  JSONObject s0 = GamePatcher.inspectPayloadCacheInDir(cacheDir, manifest);
  assertFalse(s0.getBoolean("ready"));
  assertEquals(3, s0.getInt("totalCount"));
  assertEquals(0, s0.getInt("cachedCount"));
  assertEquals(10000L, s0.getLong("totalDownloadBytes"));
  assertEquals(10000L, s0.getLong("missingBytes"));
  assertFalse(s0.getBoolean("hasPartial"));

  // 2. Partial download (.part) + 1 complete blob -> hasPartial=true, cachedCount=1
  writeBytes(cacheDir, zipSha + ".bin", 5000);
  writeBytes(cacheDir, dataSha + ".bin." + dataSha.substring(0, 12) + ".part", 700);
  JSONObject s1 = GamePatcher.inspectPayloadCacheInDir(cacheDir, manifest);
  assertFalse(s1.getBoolean("ready"));
  assertEquals(1, s1.getInt("cachedCount"));
  assertEquals(5000L, s1.getLong("cachedBytes"));
  assertEquals(5000L, s1.getLong("missingBytes"));
  assertTrue(s1.getBoolean("hasPartial"));

  // 3. All 3 blobs present with exact sizes -> ready=true, missingBytes=0
  writeBytes(cacheDir, dataSha + ".bin", 2000);
  writeBytes(cacheDir, luaSha + ".bin", 3000);
  JSONObject s2 = GamePatcher.inspectPayloadCacheInDir(cacheDir, manifest);
  assertTrue(s2.getBoolean("ready"));
  assertEquals(3, s2.getInt("cachedCount"));
  assertEquals(10000L, s2.getLong("cachedBytes"));
  assertEquals(0L, s2.getLong("missingBytes"));
 }

 @Test
 public void testErrorCatalogAndTamGoVhWordingContract() throws Exception {
  assertTrue(ErrorCatalog.known("E-DL-WIFI-ONLY"));
  assertEquals("E-DL-WIFI-ONLY", ErrorCatalog.classifyText("Cài đặt đang chọn \"Chỉ tải qua Wi-Fi\"."));
  assertEquals("Tạm gỡ VH", ErrorCatalog.actionLabel("restore"));
  assertEquals("Đóng game & Tạm gỡ VH", ErrorCatalog.actionLabel("guardRestore"));
  assertEquals("Tải sẵn gói Việt hoá (Wi-Fi / 4G·5G)", ErrorCatalog.actionLabel("preloadPayload"));

  Path androidRoot = locateAndroidRoot();
  Path uiDir = androidRoot.resolve("app/src/main/assets/ui");
  Path javaDir = androidRoot.resolve("app/src/main/java/com/stellasora/viethoa/localadb");

  String html = readUtf8(uiDir.resolve("index.html"));
  String js = readUtf8(uiDir.resolve("app.js"));
  String contentJs = readUtf8(uiDir.resolve("content.js"));
  String alertJava = readUtf8(javaDir.resolve("GameAlertViewBuilder.java"));
  String notifJava = readUtf8(javaDir.resolve("OfficialUpdateNotice.java"));
  String mainJava = readUtf8(javaDir.resolve("MainActivity.java"));

  // New "Tạm gỡ VH" buttons & text everywhere
  assertTrue(html.contains("<span>Đóng game &amp; Tạm gỡ VH</span>"));
  assertTrue(html.contains("<span>Tạm gỡ VH</span>"));
  assertTrue(html.contains("<h3>Tạm gỡ VH trước khi mở game!</h3>"));
  assertTrue(alertJava.contains("\"Tạm gỡ VH ngay\""));
  assertTrue(alertJava.contains("BẮT BUỘC TẠM GỠ VH TRƯỚC CẬP NHẬT"));
  assertTrue(notifJava.contains("\"Tạm gỡ VH ngay\""));
  assertTrue(mainJava.contains("\"Tạm gỡ VH (về bản gốc Yostar)\""));
  assertTrue(js.contains("Cần Tạm gỡ VH!"));
  assertTrue(contentJs.contains("\"title\":\"Tạm gỡ VH\""));

  // No stale "Khôi phục gốc" / "Khôi phục dữ liệu gốc" left in UI or guard screens
  assertFalse(html.contains("Khôi phục gốc"));
  assertFalse(html.contains("<span>Khôi phục</span>"));
  assertFalse(js.contains("khôi phục gốc"));
  assertFalse(alertJava.contains("Khôi phục dữ liệu gốc"));
  assertFalse(notifJava.contains("Khôi phục gốc"));

  // Preload & download network UI wiring + QA Pass-2 regressions
  assertTrue(html.contains("id=\"preload-strip\""));
  assertTrue(html.contains("data-action=\"preloadPayload\""));
  assertTrue(html.contains("id=\"settings-download-net-picker\""));
  assertTrue(html.contains("data-download-net=\"auto\""));
  assertTrue(html.contains("data-download-net=\"cellular\""));
  assertTrue(html.contains("data-download-net=\"wifi\""));
  assertTrue(js.contains("setDownloadNetwork"));
  assertTrue(js.contains("preloadPayload"));
  assertTrue(mainJava.contains("\"preloadPayload\""));
  assertTrue(mainJava.contains("\"setDownloadNetwork\""));

  String channelJava = readUtf8(javaDir.resolve("ChannelClient.java"));
  String routerJava = readUtf8(javaDir.resolve("DownloadNetworkRouter.java"));
  String serviceJava = readUtf8(javaDir.resolve("LauncherService.java"));
  String bundledNotifs = readUtf8(uiDir.resolve("notifications.json"));
  assertTrue("sync() must fall back to cached manifest on both manifest and release fetch failures",
    channelJava.contains("applyOfflineCachedManifest(out, false)") && channelJava.contains("applyOfflineCachedManifest(out, true)"));
  assertTrue("download() must avoid repeating 4.5s cellular probes after confirming cellular is unavailable",
    channelJava.contains("cellularUnavailable"));
  assertTrue("wifi-only mode must bind directly to a validated Wi-Fi Network",
    routerJava.contains("findValidatedWifiNetwork(c)") && routerJava.contains("boundWifi.openConnection(url)"));
  assertTrue("preloadPayload must declare FOREGROUND_SERVICE_TYPE_DATA_SYNC",
    serviceJava.contains("\"preloadPayload\", \"checkUpdate\""));
  assertTrue("Bundled offline notifications.json must stay synced with NOTIF-057",
    bundledNotifs.contains("NOTIF-057"));

  // NFC normalization preserved
  assertTrue(Normalizer.isNormalized(html, Normalizer.Form.NFC));
  assertTrue(Normalizer.isNormalized(js, Normalizer.Form.NFC));
  assertTrue(Normalizer.isNormalized(contentJs, Normalizer.Form.NFC));
 }

 private static void writeBytes(File dir, String name, int size) throws IOException {
  byte[] buf = new byte[size];
  Arrays.fill(buf, (byte) 'a');
  Files.write(new File(dir, name).toPath(), buf);
 }
}

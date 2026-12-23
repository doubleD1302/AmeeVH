package com.stellasora.viethoa.localadb;

import android.content.ContextWrapper;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.Assert.*;

public class DualVariantLauncherTest {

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
  throw new AssertionError("Cannot locate android/ root from working directory: " + cwd);
 }

 @Test
 public void testStoreVariantHelpersAndDefaults() throws Exception {
  JSONObject defs = Store.defaults();
  assertEquals("default", defs.getString("translation_variant"));
  assertEquals("system", defs.getString("theme"));
  assertTrue(defs.getBoolean("auto_disable_wireless_adb"));

  assertEquals("default", Store.normalizeVariant(null));
  assertEquals("default", Store.normalizeVariant(""));
  assertEquals("default", Store.normalizeVariant("   "));
  assertEquals("default", Store.normalizeVariant("default"));
  assertEquals("default", Store.normalizeVariant("DEFAULT"));
  assertEquals("default", Store.normalizeVariant("ameevh"));
  assertEquals("h2so4", Store.normalizeVariant("h2so4"));
  assertEquals("h2so4", Store.normalizeVariant("H2SO4"));
  assertEquals("h2so4", Store.normalizeVariant("  h2So4 \n"));

  assertEquals("Bản chuẩn (AmeeVH)", Store.variantLabel("default"));
  assertEquals("Bản chuẩn (AmeeVH)", Store.variantLabel(null));
  assertEquals("Bản H2SO4", Store.variantLabel("h2so4"));
  assertEquals("Bản H2SO4", Store.variantLabel("H2SO4"));

  assertEquals("AmeeVH", Store.variantShortLabel("default"));
  assertEquals("AmeeVH", Store.variantShortLabel("other"));
  assertEquals("H2SO4", Store.variantShortLabel("h2so4"));

  assertTrue(Normalizer.isNormalized(Store.variantLabel("default"), Normalizer.Form.NFC));
  assertTrue(Normalizer.isNormalized(Store.variantLabel("h2so4"), Normalizer.Form.NFC));
 }

 @Test
 public void testStoreValidateConfigVariantRules() throws Exception {
  JSONObject validDefault = Store.defaults();
  Store.validateConfig(validDefault);

  JSONObject validH2so4 = new JSONObject(validDefault.toString());
  validH2so4.put("translation_variant", "h2so4");
  Store.validateConfig(validH2so4);

  JSONObject legacyWithoutKey = new JSONObject(validDefault.toString());
  legacyWithoutKey.remove("translation_variant");
  Store.validateConfig(legacyWithoutKey);

  for (Object bad : new Object[]{"unknown", "H2SO4", "", 42, true, JSONObject.NULL}) {
   JSONObject invalid = new JSONObject(validDefault.toString());
   invalid.put("translation_variant", bad);
   try {
    Store.validateConfig(invalid);
    fail("Expected validateConfig to reject translation_variant=" + bad);
   } catch (IOException expected) {
    assertEquals("E-CONFIG-CHANNEL", ErrorCatalog.classify(expected));
   }
  }
 }

 @Test
 public void testStoreConfigReadsAndNormalizesVariantFromDisk() throws Exception {
  final File filesDir = tempFolder.newFolder("app_files");
  ContextWrapper ctx = new ContextWrapper(null) {
   @Override public File getFilesDir() { return filesDir; }
  };

  // 1. Missing config.json -> defaults to "default"
  assertEquals("default", Store.config(ctx).getString("translation_variant"));
  assertEquals("default", Store.translationVariant(ctx));

  // 2. Legacy config.json without translation_variant -> backfilled to "default"
  File cfgFile = new File(filesDir, "config.json");
  JSONObject legacy = Store.obj("repo", Store.REPO, "branch", "main", "theme", "dark");
  Files.write(cfgFile.toPath(), legacy.toString().getBytes(StandardCharsets.UTF_8));
  JSONObject loadedLegacy = Store.config(ctx);
  assertEquals("default", loadedLegacy.getString("translation_variant"));
  assertEquals("default", Store.translationVariant(ctx));

  // 3. Stored H2SO4 (case-insensitive) -> normalized to "h2so4"
  JSONObject h2 = Store.obj("repo", Store.REPO, "branch", "main", "translation_variant", "  H2SO4 ");
  Files.write(cfgFile.toPath(), h2.toString().getBytes(StandardCharsets.UTF_8));
  assertEquals("h2so4", Store.config(ctx).getString("translation_variant"));
  assertEquals("h2so4", Store.translationVariant(ctx));
 }

 @Test
 public void testChannelClientVariantAssetSelectionAndNoSilentFallback() throws Exception {
  assertEquals("StellaSora-Android-LocalADB/2.3.0", ChannelClient.USER_AGENT);

  JSONObject cfgDefault = Store.defaults();
  JSONObject cfgH2so4 = Store.defaults().put("translation_variant", "h2so4");
  ChannelClient defaultClient = new ChannelClient(null, cfgDefault);
  ChannelClient h2so4Client = new ChannelClient(null, cfgH2so4);
  assertEquals("default", defaultClient.variant);
  assertEquals("h2so4", h2so4Client.variant);

  JSONObject onlyDefaultRelease = Store.obj(
    "tag_name", "v2.2.0",
    "assets", new JSONArray()
      .put(Store.obj("name", "android_patch_manifest.json", "size", 1234L))
      .put(Store.obj("name", "stella_android_manifest.json", "size", 1234L))
  );
  assertTrue(defaultClient.hasAndroidManifest(onlyDefaultRelease));
  assertFalse("h2so4 client must NEVER fall back to default manifest", h2so4Client.hasAndroidManifest(onlyDefaultRelease));

  try {
   h2so4Client.androidManifest(onlyDefaultRelease);
   fail("Expected h2so4Client.androidManifest to throw when android_patch_manifest_h2so4.json is missing");
  } catch (IOException ex) {
   assertTrue(ex.getMessage().contains("Bản H2SO4"));
   assertTrue(ex.getMessage().contains("android_patch_manifest_h2so4.json"));
   assertEquals("E-NO-PACKAGE", ErrorCatalog.classify(ex));
  }

  JSONObject dualRelease = Store.obj(
    "tag_name", "v2.2.0",
    "assets", new JSONArray()
      .put(Store.obj("name", "android_patch_manifest.json", "url_marker", "default_asset"))
      .put(Store.obj("name", "android_patch_manifest_h2so4.json", "url_marker", "h2so4_asset"))
  );
  assertTrue(defaultClient.hasAndroidManifest(dualRelease));
  assertTrue(h2so4Client.hasAndroidManifest(dualRelease));
  assertEquals("default_asset", ChannelClient.findManifestAsset(dualRelease, "default").getString("url_marker"));
  assertEquals("h2so4_asset", ChannelClient.findManifestAsset(dualRelease, "h2so4").getString("url_marker"));
 }

 @Test
 public void testValidateManifestPreservesVariantWithoutChangingCanonicalSha256() throws Exception {
  String shaA = "a".repeat(64);
  String shaB = "b".repeat(64);
  JSONObject baseRaw = Store.obj(
    "platform", "android",
    "game_package", Store.GAME,
    "client_game_version", "2.2.0",
    "resource_version", "2612041342, *",
    "version", "2.2.0",
    "files", new JSONArray()
      .put(Store.obj(
        "path", "Persistent_Store/Tables/data.arcx",
        "size", 1024L,
        "sha256", shaA,
        "asset_platform", "android",
        "url", "https://github.com/doubleD1302/AmeeVH/releases/download/v2.2.0/data_patched_vi.arcx"
      ))
      .put(Store.obj(
        "path", "Persistent_Store/Scripts/lua.arcx",
        "size", 2048L,
        "sha256", shaB,
        "asset_platform", "android",
        "url", "https://github.com/doubleD1302/AmeeVH/releases/download/v2.2.0/lua_patched_vi.arcx"
      ))
  );

  JSONObject validatedOmitted = ChannelClient.validateManifest(new JSONObject(baseRaw.toString()));
  assertEquals("default", validatedOmitted.getString("translation_variant"));

  JSONObject rawH2so4 = new JSONObject(baseRaw.toString()).put("translation_variant", "H2SO4");
  JSONObject validatedH2so4 = ChannelClient.validateManifest(rawH2so4);
  assertEquals("h2so4", validatedH2so4.getString("translation_variant"));

  // Canonical manifest_sha256 calculation over sorted path:size:sha256 lines must stay 100% identical
  assertEquals(validatedOmitted.getString("manifest_sha256"), validatedH2so4.getString("manifest_sha256"));

  // Validate real dist manifests if present in workspace
  Path projectRoot = locateAndroidRoot().getParent();
  Path distDefault = projectRoot.resolve("dist/android_patch_manifest.json");
  Path distH2so4 = projectRoot.resolve("dist/android_patch_manifest_h2so4.json");
  if (Files.isRegularFile(distDefault) && Files.isRegularFile(distH2so4)) {
   JSONObject mDef = ChannelClient.validateManifest(new JSONObject(readUtf8(distDefault)));
   JSONObject mH2 = ChannelClient.validateManifest(new JSONObject(readUtf8(distH2so4)));
   assertEquals("default", mDef.getString("translation_variant"));
   assertEquals("h2so4", mH2.getString("translation_variant"));
   assertNotEquals("default and h2so4 manifests have distinct .arcx hashes",
     mDef.getString("manifest_sha256"), mH2.getString("manifest_sha256"));

   Set<String> shasDef = GamePatcher.collectManifestCacheShas(mDef);
   Set<String> shasH2 = GamePatcher.collectManifestCacheShas(mH2);
   assertEquals(3, shasDef.size());
   assertEquals(3, shasH2.size());
   Set<String> union = new LinkedHashSet<>(shasDef);
   union.addAll(shasH2);
   assertEquals("Shared AssetBundles zip + 2 default arcx + 2 h2so4 arcx = 5 blobs (<= 6 cache limit)", 5, union.size());
  }
 }

 @Test
 public void testPayloadCacheReuseDeductionAndBoundedPruning() throws Exception {
  File cacheDir = tempFolder.newFolder("payload_cache");
  String zipSha = "1".repeat(64);
  String defDataSha = "2".repeat(64);
  String defLuaSha = "3".repeat(64);
  String h2DataSha = "4".repeat(64);
  String h2LuaSha = "5".repeat(64);

  JSONObject h2Manifest = Store.obj(
    "total_size", 83000L + 25000L + 72000L,
    "package_zip", Store.obj("size", 83000L, "sha256", zipSha, "url", "https://example.com/bundles.zip"),
    "files", new JSONArray()
      .put(Store.obj("path", "Persistent_Store/Tables/data.arcx", "size", 25000L, "sha256", h2DataSha, "url", "https://example.com/data_h2so4.arcx"))
      .put(Store.obj("path", "Persistent_Store/Scripts/lua.arcx", "size", 72000L, "sha256", h2LuaSha, "url", "https://example.com/lua_h2so4.arcx"))
      .put(Store.obj("path", "Persistent_Store/AssetBundles/icon-0.en.unity3d", "size", 83000L, "sha256", "9".repeat(64)))
  );

  // Empty cache -> full total_size + 16 MiB required
  assertEquals(180000L + 16777216L, GamePatcher.requiredStageBytes(h2Manifest, cacheDir));

  // Populate all 5 dual-variant blobs with exact sizes
  long now = 1_700_000_000_000L;
  writeSizedBlob(cacheDir, zipSha + ".bin", 83000, now - 5000);
  writeSizedBlob(cacheDir, defDataSha + ".bin", 25500, now - 4000);
  writeSizedBlob(cacheDir, defLuaSha + ".bin", 73100, now - 3000);
  writeSizedBlob(cacheDir, h2DataSha + ".bin", 25000, now - 2000);
  writeSizedBlob(cacheDir, h2LuaSha + ".bin", 72000, now - 1000);

  // Cached direct .arcx bytes (25000 + 72000 = 97000) are subtracted from stage StatFs requirement
  assertEquals(97000L, GamePatcher.cachedReusableDirectBytes(h2Manifest, cacheDir));
  assertEquals(83000L + 16777216L, GamePatcher.requiredStageBytes(h2Manifest, cacheDir));

  // Add 3 older blobs from previous releases + 1 stale .part (>24h) + 1 fresh .part (<24h)
  String old1 = "a".repeat(64);
  String old2 = "b".repeat(64);
  String old3 = "c".repeat(64);
  writeSizedBlob(cacheDir, old1 + ".bin", 100, now - 90_000);
  writeSizedBlob(cacheDir, old2 + ".bin", 100, now - 80_000);
  writeSizedBlob(cacheDir, old3 + ".bin", 100, now - 70_000);
  writeSizedBlob(cacheDir, "stale_download.part", 50, now - GamePatcher.PAYLOAD_CACHE_PART_TTL_MS - 5000L);
  writeSizedBlob(cacheDir, "recent_download.part", 50, now - 60_000L);

  Set<String> activeH2 = GamePatcher.collectManifestCacheShas(h2Manifest);
  GamePatcher.prunePayloadCache(cacheDir, activeH2, GamePatcher.PAYLOAD_CACHE_MAX_RECENT_BINS, now);

  // All 5 current default+h2so4 blobs + old3 (6th most recent) kept; old1 & old2 evicted; stale .part deleted; recent .part kept
  assertTrue(new File(cacheDir, zipSha + ".bin").isFile());
  assertTrue(new File(cacheDir, defDataSha + ".bin").isFile());
  assertTrue(new File(cacheDir, defLuaSha + ".bin").isFile());
  assertTrue(new File(cacheDir, h2DataSha + ".bin").isFile());
  assertTrue(new File(cacheDir, h2LuaSha + ".bin").isFile());
  assertTrue(new File(cacheDir, old3 + ".bin").isFile());
  assertFalse(new File(cacheDir, old2 + ".bin").exists());
  assertFalse(new File(cacheDir, old1 + ".bin").exists());
  assertFalse(new File(cacheDir, "stale_download.part").exists());
  assertTrue(new File(cacheDir, "recent_download.part").isFile());
 }

 @Test
 public void testVariantSwitchStateAndInstallDialogTitles() {
  assertTrue(LauncherService.computeVariantSwitch(true, true, false, "h2so4", "default"));
  assertTrue(LauncherService.computeVariantSwitch(true, true, false, "default", "h2so4"));
  assertFalse(LauncherService.computeVariantSwitch(true, true, false, "default", "default"));
  assertFalse(LauncherService.computeVariantSwitch(true, true, false, "h2so4", "h2so4"));
  assertFalse("Stale receipt requires full update, not variant switch", LauncherService.computeVariantSwitch(true, true, true, "h2so4", "default"));
  assertFalse("Fresh install without receipt is not a variant switch", LauncherService.computeVariantSwitch(true, false, false, "h2so4", ""));
  assertFalse("Unavailable manifest cannot variant switch", LauncherService.computeVariantSwitch(false, true, false, "h2so4", "default"));

  assertEquals("Chuyển sang Bản H2SO4", MainActivity.installDialogTitle("h2so4", true));
  assertEquals("Chuyển sang Bản chuẩn (AmeeVH)", MainActivity.installDialogTitle("default", true));
  assertEquals("Cài Việt hoá Android — H2SO4", MainActivity.installDialogTitle("h2so4", false));
  assertEquals("Cài Việt hoá Android — AmeeVH", MainActivity.installDialogTitle("default", false));
 }

 @Test
 public void testAllJavaExceptionMessagesMapToKnownErrorCatalogCodes() throws Exception {
  Path javaDir = locateAndroidRoot().resolve("app/src/main/java/com/stellasora/viethoa/localadb");
  Pattern p = Pattern.compile("new (?:IOException|IllegalStateException|SecurityException|IllegalArgumentException)\\(\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
  List<String> unmapped = new ArrayList<>();
  int scanned = 0;
  try (Stream<Path> stream = Files.list(javaDir)) {
   for (Path f : (Iterable<Path>) stream.filter(x -> x.toString().endsWith(".java"))::iterator) {
    Matcher m = p.matcher(readUtf8(f));
    while (m.find()) {
     String msg = m.group(1).replace("\\\"", "\"");
     if (msg.isEmpty() || msg.indexOf(' ') < 0) continue;
     if (msg.endsWith("HTTP ")) msg += "404";
     scanned++;
     if ("E-UNKNOWN".equals(ErrorCatalog.classifyText(msg))) {
      unmapped.add(f.getFileName() + ": " + msg);
     }
    }
   }
  }
  assertTrue("Expected >100 scanned message literals, found " + scanned, scanned > 100);
  assertEquals("Unmapped exception literals: " + unmapped, Collections.emptyList(), unmapped);
 }

 @Test
 public void testGradleVersionAndWebViewUiAssetsContract() throws Exception {
  Path androidRoot = locateAndroidRoot();
  String gradleText = readUtf8(androidRoot.resolve("app/build.gradle"));
  assertTrue("build.gradle must have versionCode 37", gradleText.contains("versionCode 37"));
  assertTrue("build.gradle must have versionName '2.3.0'", gradleText.contains("versionName '2.3.0'"));
  assertFalse("build.gradle must not have old 2.2.2", gradleText.contains("2.2.2"));

  Path uiDir = androidRoot.resolve("app/src/main/assets/ui");
  String html = readUtf8(uiDir.resolve("index.html"));
  String js = readUtf8(uiDir.resolve("app.js"));
  String css = readUtf8(uiDir.resolve("ui.css"));

  // Version bump checks
  assertTrue(html.contains("id=\"app-version\">v2.3.0</span>"));
  assertFalse(html.contains("2.2.2"));
  assertTrue(js.contains("versionName:'2.3.0',versionCode:37"));
  assertFalse(js.contains("2.2.2"));
  assertTrue(js.contains("state.app.versionName || '2.3.0'"));
  assertTrue(js.contains("state.app.versionCode || 37"));

  String service = readUtf8(androidRoot.resolve("app/src/main/java/com/stellasora/viethoa/localadb/LauncherService.java"));
  assertTrue(service.contains("String appVer = \"2.3.0\";"));
  assertTrue(service.contains("long appCode = 37;"));

  JSONObject notices = new JSONObject(readUtf8(uiDir.resolve("notifications.json")));
  assertEquals("2.3.0", notices.getString("version"));
  JSONObject latest = notices.getJSONArray("announcements").getJSONObject(0);
  assertEquals("release", latest.getString("type"));
  assertTrue(latest.getString("title").contains("v2.3.0"));

  // CSP & no inline handlers/styles
  assertTrue(html.contains("Content-Security-Policy"));
  assertFalse(Pattern.compile("\\son[a-z]+\\s*=", Pattern.CASE_INSENSITIVE).matcher(html).find());
  assertFalse(Pattern.compile("\\sstyle\\s*=", Pattern.CASE_INSENSITIVE).matcher(html).find());

  // Unique DOM IDs
  Matcher idMatcher = Pattern.compile("\\bid=\"([^\"]+)\"").matcher(html);
  Set<String> ids = new HashSet<>();
  List<String> dupIds = new ArrayList<>();
  while (idMatcher.find()) {
   if (!ids.add(idMatcher.group(1))) dupIds.add(idMatcher.group(1));
  }
  assertEquals("Duplicate HTML IDs: " + dupIds, Collections.emptyList(), dupIds);

  // Two synchronized variant pickers (Overview .install-card and Settings)
  assertTrue(ids.contains("overview-variant-picker"));
  assertTrue(ids.contains("settings-variant-picker"));
  assertEquals(2, countOccurrences(html, "data-variant-choice=\"default\""));
  assertEquals(2, countOccurrences(html, "data-variant-choice=\"h2so4\""));
  assertTrue(html.indexOf("id=\"overview-variant-picker\"") < html.indexOf("id=\"main-action\""));
  assertTrue(html.contains("Bản chuẩn (AmeeVH)"));
  assertTrue(html.contains("Bản H2SO4"));

  // Every local <img src="..."> in index.html must exist on disk
  Matcher imgMatcher = Pattern.compile("<img[^>]+\\ssrc=\"([^\"]+)\"").matcher(html);
  while (imgMatcher.find()) {
   String src = imgMatcher.group(1);
   assertTrue("Missing UI image asset: " + src, Files.isRegularFile(uiDir.resolve(src)));
  }

  // JS & CSS wiring checks
  assertTrue(js.contains("setTranslationVariant"));
  assertTrue(js.contains("Chuyển sang Bản H2SO4"));
  assertTrue(js.contains("Chuyển sang Bản AmeeVH"));
  assertTrue(js.contains("Cài Việt hoá (H2SO4)"));
  assertTrue(css.contains(".variant-picker-row"));
  assertTrue(css.contains(".variant-segment"));
  assertTrue(ids.contains("manual-port-overlay"));
  assertTrue(ids.contains("quick-connect-port"));
  assertTrue(ids.contains("quick-connect-submit"));
  assertTrue(js.contains("connectDiscoveryFailed"));
  assertTrue(js.contains("openManualPortModal"));
  assertTrue("Quick manual port submit must use portOnly: true so stale DHCP IPv4 never blocks",
    js.contains("request('connect', {host: '127.0.0.1', connectionPort, portOnly: true})"));
  assertTrue("Message overlay must stack above manual-port-overlay", css.contains("#message-overlay { z-index: 65; }"));
  int goBackIdx = js.indexOf("goBack()");
  assertTrue(goBackIdx > 0);
  String goBackBody = js.substring(goBackIdx);
  assertTrue("goBack() must dismiss #message-overlay before #manual-port-overlay",
    goBackBody.indexOf("$('message-overlay')") < goBackBody.indexOf("$('manual-port-overlay')"));
  assertTrue(css.contains(".manual-port-box"));
  assertTrue(Normalizer.isNormalized(html, Normalizer.Form.NFC));
  assertTrue(Normalizer.isNormalized(js, Normalizer.Form.NFC));
 }

 private static void writeSizedBlob(File dir, String name, int size, long mtime) throws IOException {
  File f = new File(dir, name);
  byte[] data = new byte[size];
  Arrays.fill(data, (byte) 'x');
  Files.write(f.toPath(), data);
  f.setLastModified(mtime);
 }

 private static int countOccurrences(String haystack, String needle) {
  int count = 0, idx = 0;
  while ((idx = haystack.indexOf(needle, idx)) >= 0) {
   count++;
   idx += needle.length();
  }
  return count;
 }
}

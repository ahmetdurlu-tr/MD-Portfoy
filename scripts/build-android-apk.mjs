import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const isWin = process.platform === 'win32';
const args = new Set(process.argv.slice(2));
const syncOnly = args.has('--sync');
const openStudio = args.has('--open');

function run(cmd, cwd = rootDir, extraEnv = {}) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

function readPackageVersion() {
  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const raw = String(pkg.version || '1.0.0');
  const parts = raw.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const major = parts[0] || 1;
  const minor = parts[1] || 0;
  const patch = parts[2] || 0;
  const versionCode = major * 10000 + minor * 100 + patch;
  const shortTag = patch > 0 ? `v${major}.${minor}.${patch}` : `v${major}.${minor}`;
  return { versionName: raw, versionCode, shortTag };
}

function applyAndroidBrandingAndVersion({ versionName, versionCode }) {
  const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
  const appGradlePath = path.join(androidDir, 'app', 'build.gradle');

  // 1. Sync versionCode & versionName so APK updates install cleanly over previous builds
  if (fs.existsSync(appGradlePath)) {
    let gradle = fs.readFileSync(appGradlePath, 'utf8');
    gradle = gradle
      .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
      .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
    console.log(`Android sürüm bilgisi güncellendi: ${versionName} (code: ${versionCode})`);
  }

  // 1b. Allow non-ASCII Windows folder names (e.g. "MDPortföy") in Gradle
  const gradlePropsPath = path.join(androidDir, 'gradle.properties');
  if (fs.existsSync(gradlePropsPath)) {
    const props = fs.readFileSync(gradlePropsPath, 'utf8');
    if (!props.includes('android.overridePathCheck=true')) {
      fs.appendFileSync(gradlePropsPath, '\nandroid.overridePathCheck=true\n', 'utf8');
    }
  }

  // 2. Replace default Capacitor blue icon with MD Portföy app icon & obsidian background
  const iconAny = path.join(rootDir, 'public', 'pwa-512x512.png');
  const iconMaskable = path.join(rootDir, 'public', 'pwa-maskable-512x512.png');
  const bgXmlPath = path.join(resDir, 'values', 'ic_launcher_background.xml');

  if (fs.existsSync(path.dirname(bgXmlPath))) {
    fs.writeFileSync(
      bgXmlPath,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0F17</color>\n</resources>\n`,
      'utf8',
    );
  }

  const mipmapDirs = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];

  if (fs.existsSync(iconAny)) {
    for (const dirName of mipmapDirs) {
      const targetDir = path.join(resDir, dirName);
      if (!fs.existsSync(targetDir)) continue;
      fs.copyFileSync(iconAny, path.join(targetDir, 'ic_launcher.png'));
      fs.copyFileSync(iconAny, path.join(targetDir, 'ic_launcher_round.png'));
      fs.copyFileSync(
        fs.existsSync(iconMaskable) ? iconMaskable : iconAny,
        path.join(targetDir, 'ic_launcher_foreground.png'),
      );
    }
    console.log('MD Portföy uygulama ikonu Android projesi içine yerleştirildi.');
  }

  // 3. Patch styles.xml so status bar / navigation bar / launch background uses MD Portföy dark #0B0F17
  const stylesXmlPath = path.join(resDir, 'values', 'styles.xml');
  if (fs.existsSync(stylesXmlPath)) {
    const darkStylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.DarkActionBar">
        <item name="colorPrimary">#0B0F17</item>
        <item name="colorPrimaryDark">#0B0F17</item>
        <item name="colorAccent">#D4A853</item>
        <item name="android:windowBackground">#0B0F17</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#0B0F17</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:windowBackground">#0B0F17</item>
        <item name="windowSplashScreenBackground">#0B0F17</item>
    </style>
</resources>
`;
    fs.writeFileSync(stylesXmlPath, darkStylesXml, 'utf8');
  }

  // 4. Patch MainActivity.java: preserve Capacitor 9's exact onCreate/EdgeToEdge lifecycle
  //    and lock WebView textZoom to 100% so Android system font scale doesn't blow up UI fonts.
  const javaRoot = path.join(androidDir, 'app', 'src', 'main', 'java');
  function findMainActivity(dir) {
    if (!fs.existsSync(dir)) return null;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const found = findMainActivity(full);
        if (found) return found;
      } else if (entry.name === 'MainActivity.java') {
        return full;
      }
    }
    return null;
  }

  const mainActivityPath = findMainActivity(javaRoot);
  if (mainActivityPath) {
    const existing = fs.readFileSync(mainActivityPath, 'utf8');
    const pkgMatch = existing.match(/package\s+([^;]+);/);
    const pkgName = pkgMatch ? pkgMatch[1].trim() : 'com.ard.mdportfoy';

    const backupPluginPath = path.join(path.dirname(mainActivityPath), 'BackupFilePlugin.java');
    const backupPluginJava = `package ${pkgName};

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupFile")
public class BackupFilePlugin extends Plugin {
    private String pendingSaveContent = "";
    private String pendingSaveFilename = "varliklarim-yedek.json";

    @PluginMethod
    public void downloadBackup(PluginCall call) {
        String filename = call.getString("filename", "varliklarim-yedek.json");
        String content = call.getString("content", "");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);

                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("İndirilenler klasöründe dosya oluşturulamadı.");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                    if (out == null) {
                        call.reject("Dosya akışı açılamadı.");
                        return;
                    }
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                }

                String savedName = queryDisplayName(uri, filename);
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("cancelled", false);
                ret.put("fileName", savedName);
                ret.put("location", "İndirilenler / " + savedName);
                call.resolve(ret);
                return;
            } catch (Exception ex) {
                call.reject("Yedek indirilemedi: " + ex.getMessage());
                return;
            }
        }

        // Fallback on Android 8-9: open Save As picker
        saveBackupAs(call);
    }

    @PluginMethod
    public void saveBackupAs(PluginCall call) {
        pendingSaveFilename = call.getString("filename", "varliklarim-yedek.json");
        pendingSaveContent = call.getString("content", "");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, pendingSaveFilename);
        startActivityForResult(call, intent, "handleSaveAsResult");
    }

    @ActivityCallback
    private void handleSaveAsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) {
                call.reject("Seçilen dosya konumuna yazılamadı.");
                return;
            }
            out.write(pendingSaveContent.getBytes(StandardCharsets.UTF_8));
            out.flush();
            String savedName = queryDisplayName(uri, pendingSaveFilename);
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("cancelled", false);
            ret.put("fileName", savedName);
            ret.put("location", savedName);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Yedek kaydedilemedi: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void openBackupFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(
            Intent.EXTRA_MIME_TYPES,
            new String[] { "application/json", "text/plain", "application/octet-stream" }
        );
        startActivityForResult(call, intent, "handleOpenResult");
    }

    @ActivityCallback
    private void handleOpenResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) {
                call.reject("Seçilen dosya okunamadı.");
                return;
            }
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int n;
            while ((n = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, n);
            }
            String content = buffer.toString(StandardCharsets.UTF_8.name());
            String fileName = queryDisplayName(uri, "yedek.json");
            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("fileName", fileName);
            ret.put("content", content);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Yedek dosyası okunamadı: " + ex.getMessage());
        }
    }

    private String queryDisplayName(Uri uri, String fallback) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.isEmpty()) {
                        return name;
                    }
                }
            }
        } catch (Exception ignored) {
            // fallback
        }
        return fallback;
    }
}
`;
    fs.writeFileSync(backupPluginPath, backupPluginJava, 'utf8');

    const patchedMainActivity = `package ${pkgName};

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackupFilePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        lockWebViewTextScale();
    }

    @Override
    public void onStart() {
        super.onStart();
        lockWebViewTextScale();
    }

    @Override
    public void onResume() {
        super.onResume();
        lockWebViewTextScale();
    }

    private void lockWebViewTextScale() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setTextZoom(100);
        }
    }
}
`;
    fs.writeFileSync(mainActivityPath, patchedMainActivity, 'utf8');
    console.log('MainActivity.java ve BackupFilePlugin.java güncellendi: yazı %100 + yerel dosya yolu seçici eklendi.');
  }
}

try {
  const versionInfo = readPackageVersion();

  console.log('1/4 Web uygulaması Android APK için derleniyor (CAPACITOR_BUILD=true)...');
  run('npm run build', rootDir, { CAPACITOR_BUILD: 'true' });

  if (!fs.existsSync(androidDir)) {
    console.log('\n2/4 Android projesi ilk kez oluşturuluyor...');
    run('npx cap add android');
  } else {
    console.log('\n2/4 Mevcut android/ klasörü bulundu, senkronize ediliyor...');
  }

  console.log('\n3/4 Web dosyaları ve MD Portföy ikonu Android projesine aktarılıyor...');
  run('npx cap sync android');
  applyAndroidBrandingAndVersion(versionInfo);

  if (syncOnly) {
    console.log('\nAndroid senkronizasyonu tamamlandı.');
    process.exit(0);
  }

  if (openStudio) {
    console.log('\nAndroid Studio açılıyor...');
    run('npx cap open android');
    process.exit(0);
  }

  console.log('\n4/4 Android APK derleniyor (Gradle assembleDebug)...');
  if (!isWin) {
    const gradlewPath = path.join(androidDir, 'gradlew');
    if (fs.existsSync(gradlewPath)) {
      fs.chmodSync(gradlewPath, 0o755);
    }
  }
  const gradleCmd = isWin ? 'gradlew.bat assembleDebug' : './gradlew assembleDebug';
  run(gradleCmd, androidDir);

  const apkSource = path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    'debug',
    'app-debug.apk',
  );
  const versionedApkTarget = path.join(rootDir, `md-portfoy-${versionInfo.shortTag}.apk`);
  const latestApkTarget = path.join(rootDir, 'md-portfoy-debug.apk');

  if (fs.existsSync(apkSource)) {
    fs.copyFileSync(apkSource, versionedApkTarget);
    fs.copyFileSync(apkSource, latestApkTarget);
    console.log('\nAPK başarıyla oluşturuldu!');
    console.log(`Hazır APK: ${versionedApkTarget}`);
  } else {
    console.log(
      '\nDerleme tamamlandı. APK çıktısını android/app/build/outputs/apk/ altında kontrol edin.',
    );
  }
} catch (err) {
  console.error('\nAPK derleme sırasında bir hata oluştu.');
  console.error(
    'Not: Yerel APK derlemek için bilgisayarınızda Node.js 24+, JDK 21+ ve Android Studio / Android SDK kurulu olmalıdır.',
  );
  console.error(
    'Kurulum yapmadan APK üretmek için projeyi GitHub reponuza yükleyip Actions > Build Android APK üzerinden indirebilirsiniz.',
  );
  process.exit(1);
}

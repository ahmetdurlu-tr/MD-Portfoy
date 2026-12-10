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

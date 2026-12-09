import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const isWin = process.platform === 'win32';

function run(cmd, cwd = rootDir) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
}

try {
  console.log('1/4 Web uygulaması derleniyor (dist)...');
  run('npm run build');

  if (!fs.existsSync(androidDir)) {
    console.log('\n2/4 Android projesi ilk kez oluşturuluyor...');
    run('npx cap add android');
  } else {
    console.log('\n2/4 Mevcut android/ klasörü bulundu, senkronize ediliyor...');
  }

  console.log('\n3/4 Web dosyaları Android projesine aktarılıyor...');
  run('npx cap sync android');

  console.log('\n4/4 Android APK derleniyor (Gradle assembleDebug)...');
  const gradleCmd = isWin ? 'gradlew.bat assembleDebug' : './gradlew assembleDebug';
  run(gradleCmd, androidDir);

  const apkSource = path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    'debug',
    'app-debug.apk'
  );
  const apkTarget = path.join(rootDir, 'md-portfoy-debug.apk');

  if (fs.existsSync(apkSource)) {
    fs.copyFileSync(apkSource, apkTarget);
    console.log('\nAPK başarıyla oluşturuldu!');
    console.log(`Hazır APK: ${apkTarget}`);
  } else {
    console.log('\nDerleme tamamlandı. APK çıktısını android/app/build/outputs/apk/ altında kontrol edin.');
  }
} catch (err) {
  console.error('\nAPK derleme sırasında bir hata oluştu.');
  console.error(
    'Not: APK derlemek için bilgisayarınızda Node.js (v20+), JDK 17+ ve Android Studio / Android SDK kurulu olmalıdır.'
  );
  console.error('Alternatif olarak `npm run android:open` ile projeyi Android Studio içinde açıp Build > Build APK(s) seçebilirsiniz.');
  process.exit(1);
}

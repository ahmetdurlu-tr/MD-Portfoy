# MD Portföy — Android APK Kurulum Rehberi

Bu proje Capacitor ile Android APK üretimine hazır olarak yapılandırılmıştır.

## Gereksinimler
- **Node.js 20+**
- **JDK 17+** ve **Android Studio** (Android SDK kurulu)

## Tek Komutla APK Üretme
ZIP dosyasını bir klasöre çıkardıktan sonra klasörde terminali açın:

```bash
npm install
npm run android:apk
```

İşlem tamamlandığında kurulabilir APK dosyası proje ana klasöründe **`md-portfoy-debug.apk`** adıyla oluşturulur.

## Android Studio Üzerinden Açmak İçin
İsterseniz projeyi doğrudan Android Studio’da açıp imzalı (Release) veya Debug APK üretebilirsiniz:

```bash
npm install
npm run android:open
```

Android Studio açıldıktan sonra üst menüden **Build → Build Bundle(s) / APK(s) → Build APK(s)** seçin.

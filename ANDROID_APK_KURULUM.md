# MD Portföy — Android APK Kurulum Rehberi

Bu proje **Capacitor** ile doğrudan kurulabilir, tarayıcıdan ve GitHub'dan tamamen bağımsız çalışan **Android APK** üretimine hazır olarak yapılandırılmıştır.

---

## 1. En Kolay Yol: GitHub Üzerinden Otomatik APK Üretme (Kurulum Gerektirmez)

Bilgisayarınıza Android Studio, Java veya herhangi bir geliştirici aracı kurmanıza gerek yoktur:

1. İndirdiğiniz temiz ZIP dosyasının içindeki tüm dosyaları (`.github/workflows/build-apk.yml` dahil) GitHub reponuza (`MD-Portfoy`) yükleyin.
2. GitHub reponuzun üst menüsünden **Actions** sekmesine girin.
3. **Build Android APK** iş akışı otomatik olarak çalışacaktır (istediğiniz zaman sağ taraftaki **Run workflow** düğmesiyle de elle başlatabilirsiniz).
4. İşlem tamamlanıp yeşil tik göründüğünde (yaklaşık 2–3 dakika), iş akışına tıklayın ve sayfanın altındaki **Artifacts** bölümünden **`MD-Portfoy-Android-APK`** dosyasını indirin.
5. İnen ZIP dosyasının içindeki **`md-portfoy-v67.23.apk`** dosyasını Android telefonunuza atıp dokunarak kurun. *(İlk kurulumda Android sorarsa "Bilinmeyen kaynaklardan uygulama yüklemeye izin ver" seçeneğini onaylayın.)*

> Kurulan APK tamamen telefonun içinde çalışır; GitHub kapansa veya internet kesilse bile uygulamanız ve verileriniz süresiz olarak çalışmaya devam eder.

---

## 2. Alternatif: Kendi Bilgisayarınızda Tek Komutla APK Üretme

### Gereksinimler
- **Node.js 24+**
- **JDK 21+** ve **Android Studio** (Android SDK kurulu)

### Komutlar
ZIP dosyasını bir klasöre çıkardıktan sonra klasörde terminali açın:

```bash
npm install --legacy-peer-deps
npm run android:apk
```

İşlem tamamlandığında kurulabilir APK dosyası proje ana klasöründe **`md-portfoy-v67.23.apk`** adıyla oluşturulur.

### Android Studio Üzerinden Açmak İçin
```bash
npm install --legacy-peer-deps
npm run android:open
```

Android Studio açıldıktan sonra üst menüden **Build → Build Bundle(s) / APK(s) → Build APK(s)** seçebilirsiniz.

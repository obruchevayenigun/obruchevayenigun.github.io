# Saha Uygunsuzluk — Обручева 30

- **iPhone / bilgisayar:** https://obruchevayenigun.github.io (Safari → Paylaş → Ana Ekrana Ekle)
- **Android APK:** https://github.com/obruchevayenigun/obruchevayenigun.github.io/releases/latest


Sahada uygunsuzluk açma, taşerona Rusça/Türkçe PDF tutanak verme, taşeronun düzeltme fotoğrafı göndermesi ve şefin onaylayıp kapatması.

**Roller**
- **Admin:** her şey; kullanıcı ve firma ekler, kayıt siler, tutanak başlığını ayarlar.
- **Şef / mühendis:** kayıt açar, düzenler, kapatır; PDF ve Excel alır.
- **Taşeron:** yalnız kendi firmasına açılan kayıtları görür; "Düzelttim — kontrole gönder" ile not ve fotoğraf yollar.

**İnternetsiz çalışma:** Sinyal olmayan yerde açılan kayıt ve fotoğraflar telefonda tutulur ("gönderilmedi" etiketi görünür), internet gelince kendiliğinden gönderilir. Kayıt numarası (UY-001…) internet gelince verilir.

Kurulum bir kere yapılır, toplam 30–40 dakika sürer.

---

## 1. Firebase projesini aç (ücretsiz, kredi kartı gerekmez)

1. https://console.firebase.google.com adresine Google hesabınla gir → **Proje ekle** → ad: `saha-uygunsuzluk` → Google Analytics'i **kapat** → Oluştur.
2. Sol menü **Build → Authentication → Get started** → **Email/Password** → **Enable** → Kaydet.
3. Sol menü **Build → Firestore Database → Create database**
   - Konum: **eur3 (Europe)** (Rusya'ya en yakın)
   - **Production mode** seç → Oluştur.
4. Firestore'da **Rules** sekmesi → içindekileri tamamen sil → bu klasördeki `firestore.rules` dosyasının içeriğini yapıştır → **Publish**.
5. Sol üstte ⚙️ **Project settings → General** → aşağıda "Your apps" → **</>** (Web) simgesi → takma ad `saha` → **Register app**. Ekranda çıkan `firebaseConfig = { ... }` bilgilerini kopyala.

> Firebase'in dosya deposunu (Storage) kullanmıyoruz; fotoğraflar sıkıştırılıp veritabanında saklanıyor. Bu sayede ücretsiz plan yetiyor. Ücretsiz sınırlar: 1 GB veri (yaklaşık 4–5 bin fotoğraf), günde 50 bin okuma, 20 bin yazma.

## 2. Firebase bilgilerini uygulamaya yaz

`src/firebase-config.js` dosyasını Not Defteri ile aç, `BURAYA_YAPISTIR` yazan yerlere 1.5'te kopyaladığın değerleri yaz:

```js
export const firebaseConfig = {
  apiKey: "AIza....",
  authDomain: "saha-uygunsuzluk.firebaseapp.com",
  projectId: "saha-uygunsuzluk",
  storageBucket: "saha-uygunsuzluk.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123",
};
```

## 3. GitHub'a yükle — APK otomatik derlenir

1. https://github.com adresinde ücretsiz hesap aç.
2. Sağ üst **+ → New repository** → ad: `saha-uygunsuzluk` → **Private** seç → **Create repository**.
3. Açılan sayfada **uploading an existing file** bağlantısına tıkla → bu klasördeki **her şeyi** (`.github` klasörü dahil) sürükle bırak → **Commit changes**.
4. Üstteki **Actions** sekmesine gir. "Android APK" çalışmaya başlar (ilk sefer ~10 dakika). Yeşil tik = hazır, kırmızı çarpı = hata (tıklayıp hangi adımda kaldığına bak; en sık sebep 2. adımın unutulması).
5. Sağ taraftaki **Releases** bölümünden en yeni sürüme gir → **SahaUygunsuzluk.apk** dosyasını indir.

## 4. Telefona kur ve ilk admini oluştur

1. APK'yı telefona at (Telegram/WhatsApp/kablo) → aç → "Bilinmeyen kaynaklardan yüklemeye izin ver" → Yükle.
2. Uygulamayı aç → **İlk kurulum (yeni hesap)** → adın, e-postan, şifren → **Hesap oluştur** → **Beni admin yap**.
   (Bu sadece bir kere çalışır; ondan sonra kimse kendini admin yapamaz.)
3. **Admin paneli → Firmalar:** taşeron firmaları ve kendi ekiplerini ekle.
4. **Admin paneli → Kullanıcılar → + Kullanıcı ekle:** ad, e-posta, geçici şifre, rol (taşeron ise firması). Geçici şifreyi kişiye ilet.
5. **Admin paneli → Tutanak:** genel yüklenici adı ve obje adı (PDF başlığına yazılır).
6. **Profil:** adını ve görevini yaz (PDF'te "Выдал" alanına yazılır).

APK dosyasını diğer kişilere de aynı şekilde gönder; herkes kendi e-posta ve şifresiyle girer.

## 5. Güncelleme

GitHub'da bir dosyayı değiştirdiğinde yeni APK otomatik derlenir ve Releases'e eklenir. Yeni APK eski sürümün **üstüne** kurulur, veriler kaybolmaz (imza anahtarı `ci/debug.keystore` sabit olduğu için). Bu dosyayı silme.

## Sık sorulanlar

- **Şifremi unuttum:** giriş ekranındaki "Şifremi unuttum" e-posta gönderir (spam klasörüne de bak). Admin de kullanıcı kartından sıfırlama e-postası yollayabilir.
- **Bir çalışan ayrıldı:** Admin paneli → Kullanıcılar → kişi → "Hesap aktif" işaretini kaldır.
- **Firebase Rusya'dan açılmazsa:** Firebase sitesini açmak için VPN gerekebilir. Uygulamanın telefonlarda çalışması genelde etkilenmez, ama bunu kendi ağınızda denemek gerekir.
- **Bilgisayarda denemek (isteğe bağlı):** Node.js kuruluysa bu klasörde `npm install` ve `npm run dev` → tarayıcıda http://localhost:8000

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `src/main.js` | Uygulamanın tüm ekranları ve işleyişi |
| `src/i18n.js` | Türkçe / Rusça metinler, kategori listesi |
| `src/pdf.js` | Rusça / Türkçe A4 tutanak |
| `src/native.js` | Kamera, dosya paylaşma, geri tuşu |
| `src/firebase-config.js` | Senin Firebase bilgilerin |
| `firestore.rules` | Kim neyi görebilir / değiştirebilir (güvenlik) |
| `.github/workflows/android.yml` | GitHub'da APK derleme |
| `assets/icon-only.png` | Uygulama ikonu (1024×1024, değiştirebilirsin) |

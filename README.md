# Mobil Güvenlik ve Davranış Analizi Platformu
### Senaryo 1 — Güvenli Sürüş ve Sürücü Davranışı Analizi

> Node.js · Express · MongoDB · Socket.io · JWT · Chart.js · Leaflet

---

## İçindekiler

1. [Genel Bakış](#genel-bakış)
2. [Gereksinimler](#gereksinimler)
3. [Kurulum](#kurulum)
4. [Çalıştırma](#çalıştırma)
5. [iPhone / Mobil Bağlantı](#iphone--mobil-bağlantı)
6. [Simülatör (Telefon Yoksa)](#simülatör-telefon-yoksa)
7. [Varsayılan Hesaplar](#varsayılan-hesaplar)
8. [Özellikler](#özellikler)
9. [API Referansı](#api-referansı)
10. [Proje Yapısı](#proje-yapısı)

---

## Genel Bakış

Bu platform, araç sürücülerinin davranışlarını gerçek zamanlı olarak izleyen ve analiz eden bir web uygulamasıdır.

- **Bilgisayar** → Yönetici dashboard'u (grafikler, harita, alarmlar)
- **iPhone / Android** → Telefon kamerasıyla QR taranır, tarayıcı üzerinden sensör verisi gönderilir (GPS, ivmeölçer, jiroskop)
- **Sunucu** → Gelen veriyi analiz eder, anomali tespit eder, alarm üretir

---

## Gereksinimler

| Yazılım | Minimum Sürüm | İndirme |
|---------|--------------|---------|
| **Node.js** | v18 veya üzeri | https://nodejs.org |
| MongoDB | opsiyonel | https://www.mongodb.com |

> **MongoDB kurulu değilse sorun değil.** Uygulama otomatik olarak hafızada çalışan geçici bir veritabanı başlatır. Veriler sunucu kapatılınca silinir — geliştirme ve demo için yeterlidir.

---

## Kurulum

Terminali (Komut İstemi / PowerShell / Terminal) açın ve sırasıyla çalıştırın:

```bash
# 1. Proje klasörüne gir
cd server

# 2. Bağımlılıkları yükle (sadece ilk seferinde)
npm install
```

Bu kadar. Başka hiçbir şey yapmanıza gerek yok.

---

## Çalıştırma

```bash
# server/ klasörünün içinden:
npm start
```

Başarılı çıktı şöyle görünür:

```
🔐 HTTPS sertifikası üretiliyor…
✅ Sertifika hazır.

🚗  Güvenli Sürüş Platformu
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   Dashboard  (bilgisayar) : http://localhost:3000/dashboard
   Mobil HTTPS (iPhone)    : https://gsp.local:3443/mobile

📱  iPhone alternatif IP adresler:
   ➜  https://192.168.1.x:3443/mobile

   💡 Dashboard'da "📱 Mobil QR" butonuna tıkla, iPhone kameran ile tara!
   ⚠️  Safari "güvenli değil" uyarısı → Gelişmiş → Web Sitesini Ziyaret Et
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   Giriş: admin@gsp.com / admin123
          surucu@gsp.com / surucu123
```

Tarayıcıda şu adrese gidin:

```
http://localhost:3000
```

---

## iPhone / Mobil Bağlantı

> iPhone ve bilgisayar **aynı Wi-Fi ağında** olmalıdır.

### Adım Adım

**1.** Bilgisayarda sunucuyu başlatın (`npm start`)

**2.** Tarayıcıda dashboard'u açın → `http://localhost:3000/dashboard`

**3.** Admin hesabıyla giriş yapın (`admin@gsp.com` / `admin123`)

**4.** Sağ üstteki **"📱 Mobil QR"** butonuna tıklayın

```
┌──────────────────────────────────┐
│  📱 iPhone ile Bağlan         ✕  │
│                                  │
│      ┌──────────────────┐        │
│      │                  │        │
│      │   [QR KOD]       │        │
│      │                  │        │
│      └──────────────────┘        │
│  📷 Kameranı aç, QR'ı tara       │
│  Safari otomatik açılacak        │
└──────────────────────────────────┘
```

**5.** iPhone kamerasını QR koduna tutun → çıkan bildirime dokunun → Safari açılır

**6.** Safari **"Bu bağlantı güvenli değil"** uyarısı gösterirse:
   - Sayfayı aşağı kaydırın → **Gelişmiş**'e dokunun → **"Web Sitesini Ziyaret Et"**'e dokunun
   - Bu uyarı normal — uygulama kendi sertifikasını oluşturduğu için çıkar, sadece bir kez onaylamanız yeterli

**7.** Mobil sayfada sürücü hesabıyla giriş yapın (`surucu@gsp.com` / `surucu123`)

**8.** Listeden cihazı seçin (SIM-001) → **"Bağlan & İzlemeye Başla"**

**9.** iPhone sensör izni ister → **İzin Ver**'e dokunun

✅ Artık telefon GPS, ivmeölçer ve jiroskop verilerini sunucuya gönderiyor. Dashboard'da gerçek zamanlı grafikleri görebilirsiniz.

---

### QR Çalışmazsa — Manuel URL

QR okutamıyorsanız Safari'ye doğrudan şunu yazın:

```
https://gsp.local:3443/mobile
```

Ya da konsolda yazan IP adresini kullanın:

```
https://192.168.1.x:3443/mobile
```

---

## Simülatör (Telefon Yoksa)

Telefon yoksa veya test etmek istiyorsanız simülatörü kullanabilirsiniz. Simülatör klavye tuşlarıyla sahte sürüş senaryoları oluşturur.

```bash
# Yeni bir terminal açın, proje kök dizininden:
cd simulator
npm install    # sadece ilk seferinde
node mobileSimulator.js
```

Simülatör başladığında şu tuşları kullanın:

| Tuş | Senaryo |
|-----|---------|
| `b` | Ani fren |
| `a` | Ani hızlanma |
| `t` | Sert dönüş |
| `v` | Sarsıntı |
| `s` | Hız aşımı |
| `q` | Çıkış |

---

## Varsayılan Hesaplar

Sunucu ilk başlatıldığında bu hesaplar otomatik oluşturulur:

| Rol | E-posta | Şifre | Açıklama |
|-----|---------|-------|----------|
| **Admin** | `admin@gsp.com` | `admin123` | Tüm cihazları ve alarmları görür |
| **Sürücü** | `surucu@gsp.com` | `surucu123` | Yalnızca kendi cihazını görür |

---

## Özellikler

### Gerçek Zamanlı Dashboard
- İvmeölçer, jiroskop ve hız grafikleri (son 30 ölçüm)
- Leaflet + OpenStreetMap ile GPS rota haritası
- Aktif alarm tablosu (çözümleme butonu ile)
- Cihaz durumu (aktif / pasif, son görülme zamanı)

### Anomali Tespiti
Sunucu her gelen veriyi iki yöntemle analiz eder:

**1. Eşik Tabanlı (Anlık)**

| Alarm Türü | Koşul |
|------------|-------|
| `SUDDEN_BRAKE` | X ekseni ivmesi < −6 m/s² |
| `SUDDEN_ACCELERATION` | X ekseni ivmesi > +6 m/s² |
| `SHARP_TURN` | Y ekseni > 4.5 m/s² veya Z dönüşü > 1.0 rad/s |
| `VIBRATION_THRESHOLD` | Lineer ivme büyüklüğü > 4.5 m/s² |
| `SPEEDING` | Hız > 120 km/h |

**2. İstatistiksel (Z-skoru)**
Son 20 ölçümün kayan pencere Z-skoru hesaplanır. |Z| > 2.5 olduğunda anomali işaretlenir.

### Gürültü Filtreleme
iPhone ivmeölçeri hareketli araçta çok gürültülü veri üretir. Bunu engellemek için:
- Önce işletim sisteminin sağladığı lineer ivme (`e.acceleration`) kullanılır — yerçekimi zaten çıkarılmış
- Yoksa: Alçak geçirgen filtre (LPF α=0.8) ile yerçekimi tahmini yapılır, ham değerden çıkarılır
- Sonuç: Üstel hareketli ortalama (EMA α=0.4) ile yumuşatılır
- Alarm tekrarını önlemek için aynı cihaz + alarm türü için **5 saniyelik cooldown** uygulanır

### Güvenlik
- JWT tabanlı kimlik doğrulama (Bearer token)
- Bcrypt ile şifreler hashlenir (12 tur)
- İki rol: `admin` ve `driver` — her rol yalnızca kendi yetkisi kapsamındaki verilere erişir
- HTTPS için uygulama başlangıcında otomatik self-signed sertifika üretilir (node-forge)

---

## API Referansı

Tüm isteklerde `Content-Type: application/json` kullanılır.  
Korumalı endpoint'lerde header: `Authorization: Bearer <token>`

### Kimlik Doğrulama

```
POST /api/auth/login
Body: { "email": "...", "password": "..." }
Cevap: { "token": "...", "user": { ... } }

POST /api/auth/register
Body: { "email": "...", "password": "...", "fullName": "...", "role": "driver" }

GET /api/auth/me   [korumalı]
```

### Cihazlar

```
GET    /api/devices          [korumalı] — Cihaz listesi
POST   /api/devices          [korumalı] — Yeni cihaz kaydet
GET    /api/devices/:id      [korumalı] — Cihaz detayı
DELETE /api/devices/:id      [admin]    — Cihaz sil
```

### Sensör Verisi

```
POST /api/sensor/data        [korumalı] — Veri gönder + analiz et
GET  /api/sensor/data/:id    [korumalı] — Geçmiş veriler
GET  /api/sensor/stats/:id   [korumalı] — Günlük istatistik
GET  /api/sensor/route/:id   [korumalı] — GPS rota noktaları
```

**Veri gönderme örneği:**
```json
{
  "deviceId": "SIM-001",
  "accelerometer": { "x": -7.2, "y": 0.3, "z": 0.1 },
  "gyroscope":     { "x": 0.0,  "y": 0.0, "z": 0.5 },
  "gps": {
    "latitude": 40.1828,
    "longitude": 29.0666,
    "altitude": 120,
    "speed": 13.8
  },
  "speed": 49.7,
  "batteryLevel": 85,
  "networkType": "WIFI",
  "linearAcceleration": true
}
```

### Alarmlar

```
GET /api/alarms              [korumalı] — Alarm listesi (filtreler: resolved, severity, type)
GET /api/alarms/stats        [korumalı] — Tür ve şiddet bazlı istatistik
PUT /api/alarms/:id/resolve  [korumalı] — Alarmı çözümlendi işaretle
DELETE /api/alarms/:id       [admin]    — Alarmı sil
```

### Diğer

```
GET /api/health              — Sunucu durumu
GET /api/mobile-info         — Mobil URL listesi ve QR kodu (data URL)
```

---

## Proje Yapısı

```
rabhw/
├── README.md                ← Bu dosya
│
├── server/                  ← Ana uygulama
│   ├── app.js               ← Giriş noktası (HTTP + HTTPS + Socket.io + mDNS + QR)
│   ├── .env                 ← Ortam değişkenleri
│   ├── package.json
│   │
│   ├── config/
│   │   ├── db.js            ← MongoDB bağlantısı (bellekte fallback)
│   │   └── autoSeed.js      ← İlk başlatmada demo hesap/cihaz oluşturur
│   │
│   ├── models/
│   │   ├── User.js          ← Kullanıcı (admin / driver)
│   │   ├── Device.js        ← Araç / cihaz kaydı
│   │   ├── SensorData.js    ← Ham sensör ölçümü
│   │   └── Alarm.js         ← Tespit edilen anomaliler
│   │
│   ├── routes/
│   │   ├── auth.js          ← /api/auth/*
│   │   ├── devices.js       ← /api/devices/*
│   │   ├── sensor.js        ← /api/sensor/* (5 sn cooldown dahil)
│   │   └── alarms.js        ← /api/alarms/*
│   │
│   ├── middleware/
│   │   └── authMiddleware.js ← JWT doğrulama, rol kontrolü
│   │
│   ├── services/
│   │   └── drivingAnalysis.js ← Eşik analizi + Z-skoru anomali tespiti
│   │
│   └── public/
│       ├── index.html        ← Giriş / kayıt sayfası
│       ├── dashboard.html    ← Yönetici paneli (QR modal dahil)
│       ├── mobile.html       ← iPhone sensör istemcisi (LPF + EMA filtreli)
│       ├── js/
│       │   └── dashboard.js  ← Chart.js + Leaflet + Socket.io
│       └── css/
│           └── style.css     ← Koyu tema
│
└── simulator/
    └── mobileSimulator.js   ← Klavye ile sahte sürüş verisi üretici
```

---

## Sık Sorulan Sorular

**S: MongoDB kurulu değil, ne olur?**  
C: Hiçbir şey kurmanıza gerek yok. Uygulama otomatik olarak bellek içi veritabanı başlatır. Sunucu kapatılınca veriler silinir ama tüm özellikler çalışır.

**S: iPhone'da "Bu bağlantı güvenli değil" diyor, ne yapmalıyım?**  
C: Sayfayı aşağı kaydırın → **Gelişmiş** → **"Web Sitesini Ziyaret Et"**. Bu uyarı normaldir; uygulama kendi sertifikasını kendisi ürettiği için tarayıcı tanımaz. Gerçek bir güvenlik riski yoktur, sadece bir kez onaylamanız yeterli.

**S: GPS çalışmıyor, konumum gelmiyor.**  
C: iOS GPS yalnızca HTTPS üzerinden çalışır. `https://` ile başlayan adresi kullandığınızdan emin olun. HTTP ile açılmışsa sensörler devre dışı kalır.

**S: Sürekli SARSINTI alarmı geliyor.**  
C: Bu sorun giderildi. Uygulama artık telefon eğik tutulsa bile işletim sisteminin yerçekimini çıkardığı `acceleration` değerini kullanıyor. Bunun yanı sıra alçak geçirgen filtre ve EMA yumuşatma uygulanıyor. Aynı alarm türü 5 saniyede en fazla bir kez tetiklenebilir.

**S: Simülatör sunucuya bağlanamıyor.**  
C: Simülatör `http://localhost:3000` adresine bağlanır. Sunucunun çalışır durumda olduğundan emin olun (`npm start`). Simülatörü ayrı bir terminal penceresinde başlatın.

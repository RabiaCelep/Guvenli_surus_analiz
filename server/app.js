require('dotenv').config();
const express    = require('express');
const http       = require('http');
const https      = require('https');
const { Server } = require('socket.io');
const cors       = require('cors');
const path       = require('path');
const os         = require('os');
const forge      = require('node-forge');
const QRCode     = require('qrcode');
const { Bonjour } = require('bonjour-service');

const { connectDB, isInMemory } = require('./config/db');
const autoSeed = require('./config/autoSeed');

const authRoutes   = require('./routes/auth');
const deviceRoutes = require('./routes/devices');
const sensorRoutes = require('./routes/sensor');
const alarmRoutes  = require('./routes/alarms');

// ─── Yerel IP'leri bul ────────────────────────────────────────────────────────
function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips  = [];
  for (const iface of Object.values(nets)) {
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) ips.push(addr.address);
    }
  }
  return ips;
}

// ─── Self-signed sertifika — node-forge ───────────────────────────────────────
// gsp.local de SAN'a ekleniyor → mDNS ile HTTPS bağlantısında hostname eşleşir
function generateCert(ips = []) {
  const pki  = forge.pki;
  const keys = pki.rsa.generateKeyPair(2048);
  const cert = pki.createCertificate();

  cert.publicKey    = keys.publicKey;
  cert.serialNumber = Date.now().toString(16);
  cert.validity.notBefore = new Date();
  cert.validity.notAfter  = new Date();
  cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 1);

  const attrs = [{ name: 'commonName', value: 'gsp.local' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);

  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 2, value: 'gsp.local' },   // ← mDNS hostname
    { type: 7, ip: '127.0.0.1' },
    ...ips.map(ip => ({ type: 7, ip }))
  ];

  cert.setExtensions([
    { name: 'basicConstraints', cA: true },
    { name: 'keyUsage', keyCertSign: true, digitalSignature: true, keyEncipherment: true },
    { name: 'extKeyUsage', serverAuth: true },
    { name: 'subjectAltName', altNames }
  ]);

  cert.sign(keys.privateKey, forge.md.sha256.create());

  return {
    key:  pki.privateKeyToPem(keys.privateKey),
    cert: pki.certificateToPem(cert)
  };
}

const localIPs = getLocalIPs();
console.log('🔐 HTTPS sertifikası üretiliyor…');
const pems = generateCert(localIPs);
console.log('✅ Sertifika hazır.');

// ─── Express uygulaması ───────────────────────────────────────────────────────
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── API Rotaları ─────────────────────────────────────────────────────────────
app.use('/api/auth',    authRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/sensor',  sensorRoutes);
app.use('/api/alarms',  alarmRoutes);

app.get('/api/health', (_, res) =>
  res.json({ status: 'OK', inMemory: isInMemory(), timestamp: new Date().toISOString() })
);

/**
 * GET /api/mobile-info
 * Dashboard bu endpoint'i çağırır → QR kodu veri URL'sini ve mobil URL listesini alır.
 * Kimlik doğrulaması gerektirmez (dashboard zaten login ister).
 */
app.get('/api/mobile-info', async (req, res) => {
  try {
    const info = app.locals.mobileInfo || {};
    res.json(info);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Frontend sayfaları ───────────────────────────────────────────────────────
app.get('/dashboard', (_, res) =>
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'))
);

app.get('/mobile', (_, res) =>
  res.sendFile(path.join(__dirname, 'public', 'mobile.html'))
);

app.get('*', (_, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

// ─── HTTP + HTTPS sunucuları ──────────────────────────────────────────────────
const httpServer  = http.createServer(app);
const httpsServer = https.createServer({ key: pems.key, cert: pems.cert }, app);

// ─── Socket.io — her iki sunucuya bağla ──────────────────────────────────────
const io       = new Server(httpServer,  { cors: { origin: '*', methods: ['GET', 'POST'] } });
const ioSecure = new Server(httpsServer, { cors: { origin: '*', methods: ['GET', 'POST'] } });

function wireSocketIO(ioInstance) {
  ioInstance.on('connection', (socket) => {
    socket.on('join-device',  (id) => socket.join(`device-${id}`));
    socket.on('leave-device', (id) => socket.leave(`device-${id}`));
  });
}
wireSocketIO(io);
wireSocketIO(ioSecure);

app.set('io', io);
app.set('ioSecure', ioSecure);

// ─── Başlatma ─────────────────────────────────────────────────────────────────
connectDB()
  .then(async () => {
    await autoSeed();

    const HTTP_PORT  = parseInt(process.env.PORT       || '3000');
    const HTTPS_PORT = parseInt(process.env.HTTPS_PORT || '3443');

    httpServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`\n❌ Port ${HTTP_PORT} kullanımda!`);
        console.error(`   Çözüm (Windows): netstat -ano | findstr :${HTTP_PORT}  →  taskkill /PID <pid> /F`);
        console.error(`   Çözüm (Mac/Linux): kill $(lsof -ti:${HTTP_PORT})\n`);
      } else { console.error('HTTP sunucu hatası:', err); }
      process.exit(1);
    });

    httpsServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`\n❌ Port ${HTTPS_PORT} kullanımda!`);
        console.error(`   Çözüm (Windows): netstat -ano | findstr :${HTTPS_PORT}  →  taskkill /PID <pid> /F`);
        console.error(`   Çözüm (Mac/Linux): kill $(lsof -ti:${HTTPS_PORT})\n`);
      } else { console.error('HTTPS sunucu hatası:', err); }
      process.exit(1);
    });

    httpServer.listen(HTTP_PORT, '0.0.0.0', () => {
      httpsServer.listen(HTTPS_PORT, '0.0.0.0', async () => {

        // ── Mobil URL listesi ──
        const primaryIP  = localIPs[0] || 'localhost';
        const mobileUrls = [
          `https://gsp.local:${HTTPS_PORT}/mobile`,          // mDNS
          ...localIPs.map(ip => `https://${ip}:${HTTPS_PORT}/mobile`)  // IP
        ];
        const primaryUrl = mobileUrls[0]; // mDNS tercihli

        // ── QR Kodu üret ──
        let qrDataUrl = null;
        try {
          qrDataUrl = await QRCode.toDataURL(primaryUrl, {
            width: 256,
            margin: 2,
            color: { dark: '#0d6efd', light: '#ffffff' }
          });
          // Tüm URL'ler için QR'lar (birden fazla IP varsa ilk IP için de)
        } catch (e) {
          console.warn('QR üretilemedi:', e.message);
        }

        // ── mDNS / Bonjour duyurusu ──
        let bonjour = null;
        try {
          bonjour = new Bonjour();
          bonjour.publish({
            name: 'GSP Mobil Sensör',
            type: 'https',
            port: HTTPS_PORT,
            host: 'gsp.local',
            txt:  { path: '/mobile' }
          });
          console.log('📡 mDNS aktif: gsp.local duyuruluyor');
        } catch (e) {
          console.warn('mDNS başlatılamadı (opsiyonel):', e.message);
        }

        // app.locals'a kaydet → /api/mobile-info endpoint'i kullanır
        app.locals.mobileInfo = {
          mobileUrls,
          primaryUrl,
          qrDataUrl,
          mDNS: `https://gsp.local:${HTTPS_PORT}/mobile`
        };

        // ── Konsol çıktısı ──
        console.log('\n🚗  Güvenli Sürüş Platformu');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`   Dashboard  (bilgisayar) : http://localhost:${HTTP_PORT}/dashboard`);
        console.log(`   Mobil HTTPS (iPhone)    : https://gsp.local:${HTTPS_PORT}/mobile`);

        if (localIPs.length > 0) {
          console.log('\n📱  iPhone alternatif IP adresler:');
          localIPs.forEach(ip => console.log(`   ➜  https://${ip}:${HTTPS_PORT}/mobile`));
        }

        console.log('\n   💡 Dashboard\'da "📱 Mobil QR" butonuna tıkla, iPhone kameran ile tara!');
        console.log('   ⚠️  Safari "güvenli değil" uyarısı → Gelişmiş → Web Sitesini Ziyaret Et');
        console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('   Giriş: admin@gsp.com / admin123');
        console.log('          surucu@gsp.com / surucu123\n');

        // ── Temizlik ──
        process.on('SIGINT', () => {
          bonjour?.destroy();
          process.exit(0);
        });
      });
    });
  })
  .catch((err) => {
    console.error('Sunucu başlatılamadı:', err.message);
    process.exit(1);
  });

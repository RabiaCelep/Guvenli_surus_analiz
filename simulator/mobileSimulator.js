/**
 * Mobil Cihaz Simülatörü — Senaryo 1: Güvenli Sürüş
 *
 * Telefonu IoT düğümü olarak simüle eder; ivmeölçer, jiroskop ve GPS
 * verisi üretip Node.js sunucusuna RESTful API ile gönderir.
 *
 * Kullanım:
 *   node mobileSimulator.js
 *
 * Interaktif komutlar (çalışırken):
 *   b — Ani fren simüle et
 *   a — Ani hızlanma simüle et
 *   t — Sert dönüş simüle et
 *   v — Yüksek sarsıntı simüle et
 *   s — Hız aşımı simüle et
 *   n — Normal sürüşe dön
 *   q — Çıkış
 */
require('dotenv').config();
const axios    = require('axios');
const readline = require('readline');

const SERVER_URL   = process.env.SERVER_URL   || 'http://localhost:3000';
const DEVICE_ID    = process.env.DEVICE_ID    || 'SIM-001';
const INTERVAL_MS  = parseInt(process.env.INTERVAL_MS  || '1000');
const USER_EMAIL   = process.env.USER_EMAIL   || 'surucu@gsp.com';
const USER_PASS    = process.env.USER_PASSWORD || 'surucu123';

// Araç durumu
let position = { lat: 40.1885, lng: 29.0610 }; // Bursa, Türkiye
let speed    = 60;   // km/h
let heading  = 0;    // derece (yön)

// ─── Sensör üretici ──────────────────────────────────────────
function rand(min, max) { return Math.random() * (max - min) + min; }
function vibration()    { return rand(-0.3, 0.3); }

/**
 * Mevcut senaryoya göre sensör verisi üretir.
 * @param {'normal'|'brake'|'acceleration'|'turn'|'vibration'|'speeding'} mode
 */
function generateSensorData(mode) {
  // GPS güncelle
  const headingRad = (heading * Math.PI) / 180;
  const speedMs    = speed / 3.6;
  position.lat += (Math.cos(headingRad) * speedMs * 0.000009);
  position.lng += (Math.sin(headingRad) * speedMs * 0.000012);

  // Temel değerler (yerçekimi Z ekseninde ~9.81 m/s²)
  let ax = 0, ay = 0, az = 9.81;
  let gx = 0, gy = 0, gz = 0;

  switch (mode) {
    case 'normal':
      ax  = rand(-2, 2);
      ay  = rand(-1, 1);
      az += rand(-0.3, 0.3);
      gx  = vibration(); gy = vibration(); gz = rand(-0.2, 0.2);
      speed = Math.max(50, Math.min(90, speed + rand(-3, 3)));
      heading = (heading + rand(-5, 5) + 360) % 360;
      break;

    case 'brake':
      ax  = rand(-18, -10);  // güçlü frenleme
      ay  = rand(-2, 2);
      gz  = rand(-0.4, 0.4);
      speed = Math.max(0, speed - rand(20, 35));
      console.log('\x1b[31m⚠  ANİ FREN\x1b[0m — ax:', ax.toFixed(2), '| Hız:', speed.toFixed(0), 'km/h');
      break;

    case 'acceleration':
      ax  = rand(9, 16);     // güçlü hızlanma
      ay  = rand(-1, 1);
      gz  = rand(-0.2, 0.2);
      speed = Math.min(140, speed + rand(20, 35));
      console.log('\x1b[33m⚠  ANİ HIZLANMA\x1b[0m — ax:', ax.toFixed(2), '| Hız:', speed.toFixed(0), 'km/h');
      break;

    case 'turn':
      ax  = rand(-2, 2);
      ay  = rand(8, 14);     // yanal ivme
      gz  = rand(1.3, 2.5);  // dönüş hızı
      heading = (heading + rand(15, 30)) % 360;
      console.log('\x1b[35m⚠  SERT DÖNÜŞ\x1b[0m — ay:', ay.toFixed(2), '| gz:', gz.toFixed(2));
      break;

    case 'vibration':
      ax  = rand(-20, 20);
      ay  = rand(-20, 20);
      az  = 9.81 + rand(-15, 15);
      gx  = rand(-2, 2); gy = rand(-2, 2); gz = rand(-2, 2);
      console.log('\x1b[36m⚠  SARSINTI\x1b[0m — büyüklük:', Math.sqrt(ax**2+ay**2+(az-9.81)**2).toFixed(2));
      break;

    case 'speeding':
      ax  = rand(2, 5);
      ay  = rand(-0.5, 0.5);
      speed = Math.min(160, speed + rand(10, 20));
      console.log('\x1b[33m⚠  HIZ AŞIMI\x1b[0m — Hız:', speed.toFixed(0), 'km/h');
      break;
  }

  return {
    deviceId: DEVICE_ID,
    accelerometer: { x: +ax.toFixed(3), y: +ay.toFixed(3), z: +az.toFixed(3) },
    gyroscope:     { x: +gx.toFixed(3), y: +gy.toFixed(3), z: +gz.toFixed(3) },
    gps: {
      latitude:  +position.lat.toFixed(6),
      longitude: +position.lng.toFixed(6),
      altitude:  200,
      speed:     +(speed / 3.6).toFixed(2)
    },
    speed:        +speed.toFixed(1),
    batteryLevel: Math.floor(rand(60, 100)),
    networkType:  '4G'
  };
}

// ─── HTTP istekleri ───────────────────────────────────────────
let token = null;

async function login() {
  try {
    const { data } = await axios.post(`${SERVER_URL}/api/auth/login`,
      { email: USER_EMAIL, password: USER_PASS });
    token = data.token;
    console.log('✅  Giriş başarılı —', data.user.fullName || data.user.username);
    return true;
  } catch (err) {
    console.error('❌  Giriş başarısız:', err.response?.data?.message || err.message);
    return false;
  }
}

async function ensureDevice() {
  try {
    await axios.post(`${SERVER_URL}/api/devices`,
      { deviceId: DEVICE_ID, name: 'Simülatör Aracı',
        vehicle: { plate: '16 SIM 001', brand: 'Simülatör', model: 'Test' } },
      { headers: { Authorization: `Bearer ${token}` } });
    console.log('📱  Cihaz kaydedildi:', DEVICE_ID);
  } catch {
    console.log('📱  Cihaz zaten kayıtlı:', DEVICE_ID);
  }
}

async function sendData(mode) {
  if (!token) return;
  const payload = generateSensorData(mode);
  try {
    const { data } = await axios.post(`${SERVER_URL}/api/sensor/data`, payload,
      { headers: { Authorization: `Bearer ${token}` } });
    const ts = data.tsAnalysis;
    process.stdout.write(
      `\r📡 Gönderildi | Hız: ${payload.speed} km/h | ax:${payload.accelerometer.x.toFixed(2)} ay:${payload.accelerometer.y.toFixed(2)} | Z-skor:${ts?.zScore ?? '—'}   `
    );
    if (data.alarms?.length) {
      console.log(`\n🔔 ${data.alarms.length} alarm üretildi!`);
    }
  } catch (err) {
    console.error('\n❌  Veri gönderilemedi:', err.response?.data?.message || err.message);
  }
}

// ─── Ana döngü ────────────────────────────────────────────────
async function main() {
  console.log('╔═══════════════════════════════════════════════╗');
  console.log('║   Güvenli Sürüş Simülatörü                   ║');
  console.log('╚═══════════════════════════════════════════════╝');
  console.log(`Sunucu : ${SERVER_URL}`);
  console.log(`Cihaz  : ${DEVICE_ID}  |  Aralık: ${INTERVAL_MS}ms\n`);

  if (!(await login())) {
    console.log('\nİpucu: Önce "cd server && npm run seed" çalıştırın.');
    process.exit(1);
  }

  await ensureDevice();

  console.log('\n─── Komutlar ────────────────────────');
  console.log('  b → Ani fren          a → Ani hızlanma');
  console.log('  t → Sert dönüş        v → Sarsıntı');
  console.log('  s → Hız aşımı         n → Normal sürüş');
  console.log('  q → Çıkış');
  console.log('─────────────────────────────────────\n');

  let mode = 'normal';

  const rl = readline.createInterface({ input: process.stdin });
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);

  process.stdin.on('keypress', (ch) => {
    switch (ch) {
      case 'b': mode = 'brake';        break;
      case 'a': mode = 'acceleration'; break;
      case 't': mode = 'turn';         break;
      case 'v': mode = 'vibration';    break;
      case 's': mode = 'speeding';     break;
      case 'n': mode = 'normal';       break;
      case 'q': console.log('\nÇıkış.'); process.exit(0);
    }
  });

  // İlk veriyi hemen gönder, sonra interval'e gir
  await sendData(mode);

  setInterval(async () => {
    await sendData(mode);
    // Tek seferlik senaryolar normal'e döner
    if (['brake','acceleration','turn','vibration','speeding'].includes(mode)) {
      mode = 'normal';
    }
  }, INTERVAL_MS);
}

main();

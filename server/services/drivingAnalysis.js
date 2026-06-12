/**
 * Güvenli Sürüş — Eşik Tabanlı Anomali Tespit Modülü
 *
 * İki veri modu desteklenir:
 *   linearAcceleration = true   → Mobil istemci: lineer ivme (yerçekimi OS tarafından çıkarılmış)
 *   linearAcceleration = false  → Simülatör: ham ivme (yerçekimi dahil, z≈9.81 düz konumda)
 */

// ─── Eşikler ─────────────────────────────────────────────────────────────────

/** Ham ivme (gravity dahil) için eşikler — Simülatör */
const THRESHOLDS_RAW = {
  SUDDEN_BRAKE:        { accelX: -8,  HIGH: -12, CRITICAL: -18 },
  SUDDEN_ACCELERATION: { accelX:  8,  HIGH:  12, CRITICAL:  16 },
  SHARP_TURN:          { lateralAccel: 7, gyroZ: 1.2, HIGH: 1.8, CRITICAL: 2.5 },
  VIBRATION:           { magnitude: 18, HIGH: 22, CRITICAL: 28 },
  SPEEDING:            { speed: 120, HIGH: 135, CRITICAL: 150 }
};

/**
 * Lineer ivme (gravity yok) için eşikler — Mobil istemci.
 * Değerler çok daha küçük: gravity olmayınca gürültü de küçük.
 * Araç hareketsizken beklenen gürültü: < 0.5 m/s²
 * Gerçek ani fren/hızlanma: 5-20 m/s²
 */
const THRESHOLDS_LINEAR = {
  SUDDEN_BRAKE:        { accelX: -6,  HIGH:  -10, CRITICAL: -15 },
  SUDDEN_ACCELERATION: { accelX:  6,  HIGH:   10, CRITICAL:  15 },
  SHARP_TURN:          { lateralAccel: 4.5, gyroZ: 1.0, HIGH: 1.6, CRITICAL: 2.2 },
  VIBRATION:           { magnitude: 4.5, HIGH: 8, CRITICAL: 14 }, // << gürültü yokken düşük eşik yeterli
  SPEEDING:            { speed: 120, HIGH: 135, CRITICAL: 150 }
};

// ─── Yardımcı ─────────────────────────────────────────────────────────────────

function magnitude({ x, y, z }) {
  return Math.sqrt(x ** 2 + y ** 2 + z ** 2);
}

function severityFor(absVal, thresholds) {
  if (absVal >= Math.abs(thresholds.CRITICAL)) return 'CRITICAL';
  if (absVal >= Math.abs(thresholds.HIGH))     return 'HIGH';
  return 'MEDIUM';
}

// ─── Ana Analiz ───────────────────────────────────────────────────────────────

/**
 * Tek sensör ölçümünü analiz eder.
 *
 * @param {object} data
 *   data.accelerometer      { x, y, z }
 *   data.gyroscope          { x, y, z }
 *   data.speed              km/h
 *   data.linearAcceleration boolean — mobil istemciden mi geldi?
 * @returns {Array} Alarm nesneleri
 */
function analyzeSensorData(data) {
  const alarms = [];
  const { accelerometer: a, gyroscope: g, speed, linearAcceleration } = data;

  if (!a || !g) return alarms;

  const T = linearAcceleration ? THRESHOLDS_LINEAR : THRESHOLDS_RAW;

  // ── Ani Fren ──
  if (a.x < T.SUDDEN_BRAKE.accelX) {
    alarms.push({
      type:        'SUDDEN_BRAKE',
      severity:    severityFor(Math.abs(a.x), T.SUDDEN_BRAKE),
      description: `Ani fren! İvme X: ${a.x.toFixed(2)} m/s²`
    });
  }

  // ── Ani Hızlanma ──
  if (a.x > T.SUDDEN_ACCELERATION.accelX) {
    alarms.push({
      type:        'SUDDEN_ACCELERATION',
      severity:    severityFor(a.x, T.SUDDEN_ACCELERATION),
      description: `Ani hızlanma! İvme X: ${a.x.toFixed(2)} m/s²`
    });
  }

  // ── Sert Dönüş ──
  const lateralAccel = Math.abs(a.y);
  const rotationRate = Math.abs(g.z);
  if (lateralAccel > T.SHARP_TURN.lateralAccel || rotationRate > T.SHARP_TURN.gyroZ) {
    alarms.push({
      type:        'SHARP_TURN',
      severity:    severityFor(Math.max(rotationRate, lateralAccel / 5), T.SHARP_TURN),
      description: `Sert dönüş! Yanal: ${lateralAccel.toFixed(2)} m/s², Jiro Z: ${g.z.toFixed(2)} rad/s`
    });
  }

  // ── Sarsıntı ──
  // Lineer ivme: büyüklüğü doğrudan kullan (gravity yok)
  // Ham ivme:    z ekseninden 9.81 çıkar (telefon düz ise doğru, eğikse hatalı)
  const vibVec = linearAcceleration
    ? { x: a.x, y: a.y, z: a.z }
    : { x: a.x, y: a.y, z: a.z - 9.81 };

  const mag = magnitude(vibVec);
  if (mag > T.VIBRATION.magnitude) {
    alarms.push({
      type:        'VIBRATION_THRESHOLD',
      severity:    severityFor(mag, T.VIBRATION),
      description: `Sarsıntı eşiği aşıldı! Büyüklük: ${mag.toFixed(2)} m/s² (${linearAcceleration ? 'lineer' : 'ham'})`
    });
  }

  // ── Hız Aşımı ──
  if (speed != null && speed > T.SPEEDING.speed) {
    alarms.push({
      type:        'SPEEDING',
      severity:    severityFor(speed, T.SPEEDING),
      description: `Hız limiti aşıldı! Hız: ${speed.toFixed(1)} km/h`
    });
  }

  return alarms;
}

// ─── Zaman Serisi Analizi ─────────────────────────────────────────────────────

/**
 * Kayan pencere Z-skoru analizi.
 * linearAcceleration=true ise büyüklük doğrudan hesaplanır;
 * false ise z ekseninden 9.81 çıkarılır.
 */
function timeSeriesAnalysis(recentData) {
  if (!recentData || recentData.length < 5) {
    return { anomaly: false, zScore: 0, message: 'Yetersiz veri' };
  }

  const mags = recentData
    .filter(d => d.accelerometer)
    .map(d => {
      const a    = d.accelerometer;
      const isLn = d.linearAcceleration;
      return isLn
        ? magnitude({ x: a.x, y: a.y, z: a.z })
        : magnitude({ x: a.x, y: a.y, z: a.z - 9.81 });
    });

  const mean     = mags.reduce((s, v) => s + v, 0) / mags.length;
  const variance = mags.reduce((s, v) => s + (v - mean) ** 2, 0) / mags.length;
  const std      = Math.sqrt(variance);
  const latest   = mags[mags.length - 1];
  const zScore   = std > 0 ? (latest - mean) / std : 0;

  return {
    anomaly: Math.abs(zScore) > 2.5,
    zScore:  parseFloat(zScore.toFixed(2)),
    mean:    parseFloat(mean.toFixed(2)),
    std:     parseFloat(std.toFixed(2)),
    message: Math.abs(zScore) > 2.5
      ? `Anormal sürüş davranışı (Z-skoru: ${zScore.toFixed(2)})`
      : 'Normal sürüş'
  };
}

module.exports = { analyzeSensorData, timeSeriesAnalysis, THRESHOLDS_RAW, THRESHOLDS_LINEAR };

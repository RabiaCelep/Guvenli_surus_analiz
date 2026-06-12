const express    = require('express');
const router     = express.Router();
const SensorData = require('../models/SensorData');
const Alarm      = require('../models/Alarm');
const Device     = require('../models/Device');
const { protect } = require('../middleware/authMiddleware');
const { analyzeSensorData, timeSeriesAnalysis } = require('../services/drivingAnalysis');

// ─── Alarm cooldown (debounce) — aynı cihaz+tür için 5 saniyede 1 alarm ──────
const alarmCooldowns   = new Map();
const ALARM_COOLDOWN_MS = 5000;

function isOnCooldown(deviceId, type) {
  const key  = `${deviceId}:${type}`;
  const last = alarmCooldowns.get(key) || 0;
  if (Date.now() - last < ALARM_COOLDOWN_MS) return true;
  alarmCooldowns.set(key, Date.now());
  return false;
}

// POST /api/sensor/data  —  Mobil cihazdan sensör verisi al
router.post('/data', protect, async (req, res) => {
  try {
    const {
      deviceId, accelerometer, gyroscope, gps, speed,
      batteryLevel, networkType,
      linearAcceleration   // true → mobil lineer ivme; false/undefined → simülatör ham ivme
    } = req.body;

    const device = await Device.findOne({ deviceId });
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });

    if (req.user.role !== 'admin' && device.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Bu cihaza veri gönderme yetkiniz yok.' });
    }

    const sensorData = await SensorData.create({
      device: device._id, accelerometer, gyroscope, gps, speed, batteryLevel, networkType
    });

    await Device.findByIdAndUpdate(device._id, { isActive: true, lastSeen: new Date() });

    // Eşik tabanlı anlık analiz (linearAcceleration bayrağı ile)
    const detectedAlarms = analyzeSensorData({
      accelerometer, gyroscope, speed,
      linearAcceleration: !!linearAcceleration
    });
    const savedAlarms = [];

    for (const al of detectedAlarms) {
      // Cooldown kontrolü — aynı cihaz+tür için 5 sn geçmemişse kaydetme
      if (isOnCooldown(deviceId, al.type)) continue;

      const alarm = await Alarm.create({
        device: device._id,
        user:   device.owner,
        type:        al.type,
        severity:    al.severity,
        description: al.description,
        sensorSnapshot: {
          accelerometer, gyroscope, speed,
          location: gps ? { latitude: gps.latitude, longitude: gps.longitude } : undefined
        }
      });
      savedAlarms.push(alarm);
    }

    // Zaman serisi analizi (son 20 kayıt üzerinde)
    const recent = await SensorData.find({ device: device._id })
      .sort({ timestamp: -1 }).limit(20).lean();
    const tsResult = timeSeriesAnalysis(recent.reverse());

    // Socket.io gerçek zamanlı yayın (HTTP + HTTPS sunuculara)
    const io       = req.app.get('io');
    const ioSecure = req.app.get('ioSecure');
    const payload = {
      sensorData: { ...sensorData.toObject(), deviceId },
      alarms:     savedAlarms,
      tsAnalysis: tsResult
    };

    [io, ioSecure].forEach(s => {
      if (!s) return;
      s.to(`device-${deviceId}`).emit('sensor-update', payload);
      s.emit('global-update', payload);
      if (savedAlarms.length > 0) s.emit('new-alarm', savedAlarms);
    });

    res.status(201).json({ sensorData, alarms: savedAlarms, tsAnalysis: tsResult });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/sensor/data/:deviceId  —  Geçmiş sensör verileri
router.get('/data/:deviceId', protect, async (req, res) => {
  try {
    const device = await Device.findOne({ deviceId: req.params.deviceId });
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });

    if (req.user.role !== 'admin' && device.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Erişim reddedildi.' });
    }

    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const data  = await SensorData.find({ device: device._id })
      .sort({ timestamp: -1 }).limit(limit).lean();

    res.json(data.reverse());
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/sensor/stats/:deviceId  —  Günlük istatistikler
router.get('/stats/:deviceId', protect, async (req, res) => {
  try {
    const device = await Device.findOne({ deviceId: req.params.deviceId });
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const data   = await SensorData.find({ device: device._id, timestamp: { $gte: today } }).lean();
    const speeds = data.filter(d => d.speed != null).map(d => d.speed);

    const avg = speeds.length ? speeds.reduce((s, v) => s + v, 0) / speeds.length : 0;
    const max = speeds.length ? Math.max(...speeds) : 0;

    res.json({
      dataPoints: data.length,
      avgSpeed:   parseFloat(avg.toFixed(1)),
      maxSpeed:   parseFloat(max.toFixed(1))
    });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/sensor/route/:deviceId  —  GPS güzergah verisi
router.get('/route/:deviceId', protect, async (req, res) => {
  try {
    const device = await Device.findOne({ deviceId: req.params.deviceId });
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });

    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const data  = await SensorData.find(
      { device: device._id, 'gps.latitude': { $exists: true } },
      { gps: 1, timestamp: 1, speed: 1 }
    ).sort({ timestamp: -1 }).limit(limit).lean();

    res.json(data.reverse().map(d => ({
      lat: d.gps.latitude,
      lng: d.gps.longitude,
      speed: d.speed,
      time: d.timestamp
    })));
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

module.exports = router;

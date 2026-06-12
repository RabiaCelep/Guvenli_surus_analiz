const express = require('express');
const router  = express.Router();
const Alarm   = require('../models/Alarm');
const Device  = require('../models/Device');
const { protect, adminOnly } = require('../middleware/authMiddleware');

async function userDeviceIds(user) {
  if (user.role === 'admin') return null; // null = tüm cihazlar
  const devices = await Device.find({ owner: user._id }, '_id');
  return devices.map(d => d._id);
}

// GET /api/alarms
router.get('/', protect, async (req, res) => {
  try {
    const ids    = await userDeviceIds(req.user);
    const filter = ids ? { device: { $in: ids } } : {};

    if (req.query.resolved !== undefined) filter.resolved  = req.query.resolved === 'true';
    if (req.query.severity)               filter.severity  = req.query.severity;
    if (req.query.type)                   filter.type      = req.query.type;

    const limit  = Math.min(parseInt(req.query.limit) || 50, 200);
    const alarms = await Alarm.find(filter)
      .populate('device', 'deviceId name vehicle')
      .populate('user',   'username fullName')
      .sort({ timestamp: -1 })
      .limit(limit);

    res.json(alarms);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/alarms/stats
router.get('/stats', protect, async (req, res) => {
  try {
    const ids    = await userDeviceIds(req.user);
    const filter = ids ? { device: { $in: ids } } : {};

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [total, unresolved, todayCount, byType, bySeverity] = await Promise.all([
      Alarm.countDocuments(filter),
      Alarm.countDocuments({ ...filter, resolved: false }),
      Alarm.countDocuments({ ...filter, timestamp: { $gte: today } }),
      Alarm.aggregate([
        { $match: filter },
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Alarm.aggregate([
        { $match: filter },
        { $group: { _id: '$severity', count: { $sum: 1 } } }
      ])
    ]);

    res.json({ total, unresolved, todayCount, byType, bySeverity });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// PUT /api/alarms/:id/resolve
router.put('/:id/resolve', protect, async (req, res) => {
  try {
    const alarm = await Alarm.findById(req.params.id);
    if (!alarm) return res.status(404).json({ message: 'Alarm bulunamadı.' });

    alarm.resolved   = true;
    alarm.resolvedAt = new Date();
    alarm.resolvedBy = req.user._id;
    await alarm.save();

    res.json(alarm);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// DELETE /api/alarms/:id  (admin only)
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await Alarm.findByIdAndDelete(req.params.id);
    res.json({ message: 'Alarm silindi.' });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

module.exports = router;

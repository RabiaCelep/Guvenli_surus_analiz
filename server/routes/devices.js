const express = require('express');
const router  = express.Router();
const Device  = require('../models/Device');
const { protect, adminOnly } = require('../middleware/authMiddleware');

// GET /api/devices
router.get('/', protect, async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { owner: req.user._id };
    const devices = await Device.find(filter).populate('owner', 'username email fullName');
    res.json(devices);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// POST /api/devices
router.post('/', protect, async (req, res) => {
  try {
    const { deviceId, name, vehicle } = req.body;
    if (!deviceId || !name) {
      return res.status(400).json({ message: 'deviceId ve name zorunludur.' });
    }
    if (await Device.findOne({ deviceId })) {
      return res.status(400).json({ message: 'Bu deviceId zaten kayıtlı.' });
    }
    const device = await Device.create({ deviceId, name, owner: req.user._id, vehicle });
    res.status(201).json(device);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/devices/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const device = await Device.findById(req.params.id).populate('owner', 'username email');
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });
    if (req.user.role !== 'admin' && device.owner._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Erişim reddedildi.' });
    }
    res.json(device);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// DELETE /api/devices/:id  (admin only)
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const device = await Device.findByIdAndDelete(req.params.id);
    if (!device) return res.status(404).json({ message: 'Cihaz bulunamadı.' });
    res.json({ message: 'Cihaz silindi.' });
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

// GET /api/devices/all/list (admin only)
router.get('/all/list', protect, adminOnly, async (req, res) => {
  try {
    const devices = await Device.find({}).populate('owner', 'username fullName');
    res.json(devices);
  } catch (err) {
    res.status(500).json({ message: 'Sunucu hatası.', error: err.message });
  }
});

module.exports = router;

const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
  deviceId:  { type: String, required: true, unique: true, trim: true },
  name:      { type: String, required: true, trim: true },
  owner:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vehicle: {
    plate: { type: String, trim: true },
    brand: { type: String, trim: true },
    model: { type: String, trim: true }
  },
  isActive:      { type: Boolean, default: false },
  lastSeen:      { type: Date },
  registeredAt:  { type: Date, default: Date.now }
});

module.exports = mongoose.model('Device', deviceSchema);

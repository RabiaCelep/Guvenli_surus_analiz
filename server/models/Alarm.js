const mongoose = require('mongoose');

const alarmSchema = new mongoose.Schema({
  device: { type: mongoose.Schema.Types.ObjectId, ref: 'Device', required: true },
  user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  type: {
    type: String,
    enum: ['SUDDEN_BRAKE', 'SHARP_TURN', 'SUDDEN_ACCELERATION', 'VIBRATION_THRESHOLD', 'SPEEDING', 'OFF_ROUTE'],
    required: true
  },
  severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], required: true },
  description: { type: String },
  sensorSnapshot: {
    accelerometer: { x: Number, y: Number, z: Number },
    gyroscope:     { x: Number, y: Number, z: Number },
    speed:         Number,
    location:      { latitude: Number, longitude: Number }
  },
  timestamp:  { type: Date, default: Date.now },
  resolved:   { type: Boolean, default: false },
  resolvedAt: { type: Date },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

alarmSchema.index({ device: 1, timestamp: -1 });
alarmSchema.index({ resolved: 1 });

module.exports = mongoose.model('Alarm', alarmSchema);

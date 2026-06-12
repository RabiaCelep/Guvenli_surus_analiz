const mongoose = require('mongoose');

const sensorDataSchema = new mongoose.Schema({
  device: { type: mongoose.Schema.Types.ObjectId, ref: 'Device', required: true },
  timestamp: { type: Date, default: Date.now },
  accelerometer: {
    x: Number, // m/s²  — ileri/geri ekseni
    y: Number, // m/s²  — sol/sağ ekseni
    z: Number  // m/s²  — yukarı/aşağı ekseni (yerçekimi ~9.81)
  },
  gyroscope: {
    x: Number, // rad/s
    y: Number,
    z: Number  // dönüş hızı (sert dönüş tespitinde kullanılır)
  },
  gps: {
    latitude:  Number,
    longitude: Number,
    altitude:  Number,
    speed:     Number  // m/s (GPS'ten gelen ham hız)
  },
  speed:        { type: Number }, // km/h
  batteryLevel: { type: Number }, // %
  networkType:  { type: String }  // '4G', 'WiFi', ...
});

sensorDataSchema.index({ device: 1, timestamp: -1 });

module.exports = mongoose.model('SensorData', sensorDataSchema);

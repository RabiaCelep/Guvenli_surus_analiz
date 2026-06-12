/**
 * Seed scripti — Yerel MongoDB'ye bağlanarak test verisi oluşturur.
 * Çalıştır: node scripts/seed.js
 *
 * Not: Sunucu in-memory modda çalışırken bu script geçersizdir.
 * Sunucu otomatik seed yapar (config/autoSeed.js).
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const User   = require('../models/User');
const Device = require('../models/Device');

async function seed() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/guvenli-suruş';
  await mongoose.connect(uri);
  console.log('MongoDB bağlandı:', uri);

  // Admin
  let admin = await User.findOne({ email: 'admin@gsp.com' });
  if (!admin) {
    admin = await User.create({
      username: 'admin', email: 'admin@gsp.com',
      password: 'admin123', fullName: 'Sistem Yöneticisi', role: 'admin'
    });
    console.log('Admin oluşturuldu → admin@gsp.com / admin123');
  } else console.log('Admin zaten mevcut');

  // Sürücü
  let driver = await User.findOne({ email: 'surucu@gsp.com' });
  if (!driver) {
    driver = await User.create({
      username: 'surucu01', email: 'surucu@gsp.com',
      password: 'surucu123', fullName: 'Ahmet Yılmaz', role: 'driver'
    });
    console.log('Sürücü oluşturuldu → surucu@gsp.com / surucu123');
  } else console.log('Sürücü zaten mevcut');

  // Cihazlar
  for (const d of [
    { deviceId: 'SIM-001', name: 'Test Aracı 1', owner: driver._id,
      vehicle: { plate: '16 GSP 001', brand: 'Toyota', model: 'Corolla' } },
    { deviceId: 'SIM-002', name: 'Yönetici Aracı', owner: admin._id,
      vehicle: { plate: '16 GSP 002', brand: 'Ford', model: 'Focus' } }
  ]) {
    if (!(await Device.findOne({ deviceId: d.deviceId }))) {
      await Device.create(d);
      console.log('Cihaz oluşturuldu →', d.deviceId);
    } else console.log('Cihaz zaten mevcut →', d.deviceId);
  }

  console.log('\nSeed tamamlandı.');
  await mongoose.disconnect();
}

seed().catch(console.error);

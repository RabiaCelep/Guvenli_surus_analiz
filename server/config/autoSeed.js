/**
 * Otomatik seed — in-memory modda veya boş veritabanında
 * varsayılan kullanıcı ve cihazları oluşturur.
 */
const User   = require('../models/User');
const Device = require('../models/Device');

async function autoSeed() {
  const userCount = await User.countDocuments();
  if (userCount > 0) return; // Zaten veri var

  console.log('🌱 Veritabanı boş, örnek veriler oluşturuluyor...');

  const admin = await User.create({
    username: 'admin',
    email:    'admin@gsp.com',
    password: 'admin123',
    fullName: 'Sistem Yöneticisi',
    role:     'admin'
  });

  const driver = await User.create({
    username: 'surucu01',
    email:    'surucu@gsp.com',
    password: 'surucu123',
    fullName: 'Ahmet Yılmaz',
    role:     'driver'
  });

  await Device.create([
    {
      deviceId: 'SIM-001',
      name:     'Test Aracı 1',
      owner:    driver._id,
      vehicle:  { plate: '16 GSP 001', brand: 'Toyota', model: 'Corolla' }
    },
    {
      deviceId: 'SIM-002',
      name:     'Yönetici Aracı',
      owner:    admin._id,
      vehicle:  { plate: '16 GSP 002', brand: 'Ford', model: 'Focus' }
    }
  ]);

  console.log('✅ Örnek veriler oluşturuldu:');
  console.log('   admin@gsp.com    / admin123   (Admin)');
  console.log('   surucu@gsp.com   / surucu123  (Sürücü)');
  console.log('   Cihazlar: SIM-001, SIM-002\n');
}

module.exports = autoSeed;

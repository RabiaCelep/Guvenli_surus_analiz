const mongoose = require('mongoose');

let _memServer  = null;
let _isInMemory = false;

const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (uri) {
    try {
      const conn = await mongoose.connect(uri);
      console.log(`MongoDB bağlandı: ${conn.connection.host}`);
      return;
    } catch (err) {
      console.warn(`MongoDB bağlantısı başarısız (${err.message}), in-memory başlatılıyor...`);
    }
  }

  const { MongoMemoryServer } = require('mongodb-memory-server');
  _memServer  = await MongoMemoryServer.create();
  _isInMemory = true;
  await mongoose.connect(_memServer.getUri());
  console.log('⚡ In-memory MongoDB başlatıldı (kalıcı değil — üretim için MONGO_URI ayarlayın)');
};

const isInMemory = () => _isInMemory;

process.on('SIGINT', async () => {
  await mongoose.disconnect();
  if (_memServer) await _memServer.stop();
  process.exit(0);
});

module.exports = { connectDB, isInMemory };

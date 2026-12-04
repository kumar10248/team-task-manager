const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
require('dotenv').config();
const mongoose = require('mongoose');
const URI = (process.env.MONGO_URI || '').trim();

if (!URI) {
  console.error('❌ MONGO_URI is not configured in environment variables (.env).');
} else {
  mongoose
    .connect(URI, {
      maxPoolSize: 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    })
    .then(() => console.log('Connected to mongoDB'))
    .catch((err) => console.error('MongoDB connection error:', err));
}

module.exports = mongoose;

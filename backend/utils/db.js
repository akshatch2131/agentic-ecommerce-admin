const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Connect to MongoDB using required MONGO_URI from environment.
 */
async function connectDB() {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    throw new Error('Missing required environment variable: MONGO_URI');
  }
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri);
  } catch (err) {
    // Fallback for macOS / Personal Hotspot routers whose local DNS rejects Node c-ares SRV lookups
    if (uri.startsWith('mongodb+srv://') && /EBADRESP|querySrv/i.test(err.message)) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri);
    } else {
      throw err;
    }
  }
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

module.exports = { connectDB };

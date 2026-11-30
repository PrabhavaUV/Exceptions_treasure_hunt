import mongoose from 'mongoose';

/**
 * Connects to MongoDB using MONGO_URI and attaches connection lifecycle listeners.
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/golden_ticket_hunt';

  mongoose.connection.on('connected', () => {
    console.log('[MongoDB] Connected successfully');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected');
  });

  await mongoose.connect(mongoUri);
  return mongoose.connection;
}

/**
 * Returns current Mongoose connection state and readable status string.
 */
export function getDbStatus() {
  const dbState = mongoose.connection.readyState;
  return {
    dbState,
    dbStatus: dbState === 1 ? 'connected' : 'disconnected',
  };
}

const mongoose = require('mongoose');

/**
 * Connects to MongoDB using the MONGO_URI environment variable.
 */
async function connectDB() {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is required. Set it in the deployment environment or local .env file.');
  }

  try {
    const conn = await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    throw new Error(`MongoDB connection failed: ${error.message}`);
  }
}

/**
 * Runs a database operation inside a MongoDB transaction when supported
 * (e.g. replica sets / MongoDB Atlas), and gracefully falls back to
 * non-transactional execution on standalone MongoDB instances.
 */
async function runWithTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    const isStandaloneError =
      error.code === 20 ||
      (typeof error.message === 'string' &&
        (error.message.includes('Transaction numbers are only allowed') ||
          error.message.includes('retryable writes') ||
          error.message.includes('retryWrites') ||
          error.message.includes('Retryable writes are not supported')));

    if (isStandaloneError) {
      return await work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = connectDB;
module.exports.runWithTransaction = runWithTransaction;

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const transactionRoutes = require('./routes/transactionRoutes');
const customerRoutes = require('./routes/customerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const productRoutes = require('./routes/productRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
const allowedOrigins = [...(process.env.CORS_ORIGINS || '').split(','), process.env.FRONTEND_URL || '']
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || process.env.NODE_ENV !== 'production' || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
      return callback(null, true);
    }
    const error = new Error('Origin is not allowed by CORS.');
    error.statusCode = 403;
    return callback(error);
  },
}));
app.use(express.json());

// Health check route
app.get('/api/health', (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    status: databaseConnected ? 'OK' : 'DEGRADED',
    database: databaseConnected ? 'connected' : 'disconnected',
    message: databaseConnected ? 'VoiceSakhi backend is ready' : 'Database connection is not ready',
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use('/api/transactions', transactionRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/products', productRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  connectDB()
    .then(() => app.listen(PORT, () => console.log(`VoiceSakhi server running on port ${PORT}`)))
    .catch((error) => {
      console.error(`Backend startup failed: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = app;

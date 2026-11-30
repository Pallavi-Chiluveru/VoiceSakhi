require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const http = require('http');
const { attachLiveAgent } = require('./services/liveAgent');
const connectDB = require('./config/db');
const transactionRoutes = require('./routes/transactionRoutes');
const customerRoutes = require('./routes/customerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/authRoutes');
const agentRoutes = require('./routes/agentRoutes');
const authenticate = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5001;
process.env.JWT_SECRET ||= 'voicesakhi-development-secret-change-before-production';
if (process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be configured with at least 32 characters.');

// Middleware
const isLoopbackOrigin = (origin) => {
  try {
    const { hostname } = new URL(origin);
    return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname.toLowerCase());
  } catch {
    return true;
  }
};
const allowedOrigins = [...(process.env.CORS_ORIGINS || '').split(','), process.env.FRONTEND_URL || '']
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter((origin) => origin && !(process.env.NODE_ENV === 'production' && isLoopbackOrigin(origin)));

app.use(cors({
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
  optionsSuccessStatus: 204,
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ''))) {
      return callback(null, true);
    }
    const error = new Error('Origin is not allowed by CORS.');
    error.statusCode = 403;
    return callback(error);
  },
}));
app.use(express.json());
app.use(cookieParser());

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
app.get('/api/status', (req, res) => res.json({ geminiAvailable: Boolean(process.env.GEMINI_API_KEY) }));

app.use('/api/auth', authRoutes);
app.use('/api/agent', authenticate, agentRoutes);

// API routes
app.use('/api/transactions', authenticate, transactionRoutes);
app.use('/api/customers', authenticate, customerRoutes);
app.use('/api/payments', authenticate, paymentRoutes);
app.use('/api/products', authenticate, productRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  connectDB()
    .then(() => {
      const { WebSocketServer, WebSocket } = require('ws');
      const server = http.createServer(app);
      attachLiveAgent(server, WebSocketServer, WebSocket);
      server.listen(PORT, '0.0.0.0', () => console.log(`VoiceSakhi server running on port ${PORT}`));
    })
    .catch((error) => {
      console.error(`Backend startup failed: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = app;

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const coreRoutes = require('./routes/coreRoutes');

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length > 0 ? allowedOrigins : true,
  credentials: true,
}));
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ success: true, service: 'FirstGear DSMS API', timestamp: new Date().toISOString() });
});

// Auth & domain routes
app.use('/api/auth', authRoutes);
app.use('/api', coreRoutes);

// 404 fallback
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// Central error handler
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;
app.listen(PORT, () => {
  console.log(`FirstGear DSMS API running at http://localhost:${PORT}`);
});

module.exports = app;

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const enquiryRoutes = require('./routes/enquiryRoutes');
const coreRoutes = require('./routes/coreRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const licenceRoutes = require('./routes/licenceRoutes');
const fleetRoutes = require('./routes/fleetRoutes');
const financeRoutes = require('./routes/financeRoutes');
const routeRoutes = require('./routes/routeRoutes');
const integrationRoutes = require('./routes/integrationRoutes');
const aiRoutes = require('./routes/aiRoutes');
const gpsRoutes = require('./routes/gpsRoutes');
const vehicleAllotmentRoutes = require('./routes/vehicleAllotmentRoutes');
const inspectionRoutes = require('./routes/inspectionRoutes');

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ success: true, service: 'FirstGear DSMS API', timestamp: new Date().toISOString() });
});

// Domain REST routes
app.use('/api/auth', authRoutes);
app.use('/api/enquiries', enquiryRoutes);
app.use('/api', coreRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/licences', licenceRoutes);
app.use('/api/fleet', fleetRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/operations', integrationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/gps', gpsRoutes);
app.use('/api/vehicle-allotments', vehicleAllotmentRoutes);
app.use('/api/inspections', inspectionRoutes);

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

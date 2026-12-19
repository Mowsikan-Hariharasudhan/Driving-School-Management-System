const router = require('express').Router();
const { z } = require('zod');
const { asyncHandler } = require('../middleware/errorHandler');
const { authenticate } = require('../middleware/auth');
const authService = require('../services/authService');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
  pickupAddress: z.string().optional(),
  prefersWomanInstructor: z.boolean().optional(),
});

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const data = await authService.login(email, password);
  res.json({ success: true, ...data });
}));

router.post('/register', asyncHandler(async (req, res) => {
  const payload = registerSchema.parse(req.body);
  const data = await authService.registerLearner(payload);
  res.status(201).json({ success: true, ...data });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
}));

module.exports = router;

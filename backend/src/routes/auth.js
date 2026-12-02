import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User, Settings, DEFAULT_SETTINGS } from '../models/index.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { badRequest, unauthorized, HttpError } from '../utils/httpError.js';

const router = Router();
const MIN_PASSWORD = 8;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
  skip: () => process.env.NODE_ENV === 'test',
});

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) throw badRequest(`Password must be at least ${MIN_PASSWORD} characters`, { password: `At least ${MIN_PASSWORD} characters` });
}

/** GET /api/auth/status – tells the app whether the owner account still has to be created. */
router.get('/status', async (_req, res) => {
  res.json({ needsSetup: (await User.countDocuments()) === 0 });
});

/** POST /api/auth/setup – first run only: create the owner account. */
router.post('/setup', loginLimiter, async (req, res) => {
  if ((await User.countDocuments()) > 0) throw new HttpError(403, 'The owner account already exists. Please log in.');
  const { name, email, password, company } = req.body || {};
  checkPassword(password);
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  await Settings.updateOne(
    { key: 'main' },
    { $setOnInsert: { key: 'main', ...DEFAULT_SETTINGS, ...(company && String(company).trim() ? { company: String(company).trim() } : {}) } },
    { upsert: true },
  );
  res.status(201).json({ token: signToken(user), user: user.toJSON() });
});

/** POST /api/auth/login */
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw badRequest('Email and password are required');
  const user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) throw unauthorized('Wrong email or password');
  res.json({ token: signToken(user), user: user.toJSON() });
});

router.get('/me', requireAuth, (req, res) => res.json(req.user.toJSON()));

router.put('/me', requireAuth, async (req, res) => {
  const { name, email } = req.body || {};
  if (name !== undefined) req.user.name = name;
  if (email !== undefined) req.user.email = email;
  await req.user.save();
  res.json(req.user.toJSON());
});

router.put('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!(await bcrypt.compare(String(currentPassword || ''), req.user.passwordHash))) throw badRequest('Current password is wrong', { currentPassword: 'Wrong password' });
  checkPassword(newPassword);
  req.user.passwordHash = await bcrypt.hash(newPassword, 12);
  await req.user.save();
  res.json({ ok: true });
});

export default router;

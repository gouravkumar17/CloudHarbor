import jwt from 'jsonwebtoken';
import { User } from '../models.js';
import { h, fail } from '../lib/helpers.js';

const { JWT_SECRET, COOKIE_SECURE } = process.env;

// Session cookie that page scripts cannot read
const cookie = { httpOnly: true, sameSite: 'strict', secure: COOKIE_SECURE === 'true', path: '/' };
const MONTH = 30 * 24 * 3600 * 1000;

export function startSession(res, user, remember) {
  const token = jwt.sign(
    { id: user.id, v: user.sessionVersion, r: remember },
    JWT_SECRET,
    { expiresIn: remember ? '30d' : '1d' }
  );
  res.cookie('session', token, remember ? { ...cookie, maxAge: MONTH } : cookie);
}

export const endSession = res => res.clearCookie('session', cookie);

const readCookie = (req, name) =>
  req.headers.cookie?.split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);

// CSRF protection: other websites cannot add this header
export function csrf(req, res, next) {
  if (req.method === 'GET' || req.get('x-requested-with') === 'cloudharbor') return next();
  res.status(403).json({ error: 'Request blocked. Refresh the page.' });
}

// Only lets signed-in users through
export const requireLogin = h(async (req, res, next) => {
  let session;
  try { session = jwt.verify(readCookie(req, 'session'), JWT_SECRET); }
  catch { fail(401, 'Please log in again'); }

  const user = await User.findById(session.id);
  if (!user || user.sessionVersion !== (session.v || 0)) fail(401, 'Please log in again');

  req.uid = user.id;
  req.user = user;
  req.remember = Boolean(session.r);
  next();
});

// Rate limit for wrong passwords (kept in memory)
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;

export function limiter(key) {
  let t = attempts.get(key);
  if (!t || Date.now() >= t.until) t = { count: 0, until: Date.now() + WINDOW };
  if (t.count >= 5) fail(429, 'Too many wrong attempts. Try again in 15 minutes.');
  return {
    miss: () => attempts.set(key, { ...t, count: t.count + 1 }),
    clear: () => attempts.delete(key),
  };
}
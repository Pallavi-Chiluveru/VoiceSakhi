const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const sameSite = process.env.COOKIE_SAME_SITE || (process.env.NODE_ENV === 'production' ? 'none' : 'lax');
const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || sameSite === 'none',
  sameSite,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

function publicUser(user) { return { id: user._id, ownerName: user.ownerName, shopName: user.shopName, email: user.email, phone: user.phone, preferredUiLanguage: user.preferredUiLanguage || null }; }
function setSession(res, user) {
  const token = jwt.sign({}, process.env.JWT_SECRET, { subject: String(user._id), expiresIn: '7d' });
  res.cookie('voicesakhi_token', token, sessionCookieOptions);
}
exports.register = async (req, res, next) => {
  try {
    const { ownerName, shopName, email, phone, password } = req.body || {};
    if (![ownerName, shopName, email, phone, password].every((value) => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must contain at least 8 characters.' });
    }

    const existingUser = await User.exists({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      ownerName: ownerName.trim(),
      shopName: shopName.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      passwordHash: await bcrypt.hash(password, 12),
    });
    setSession(res, user);
    return res.status(201).json({ success: true, data: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    if (error.name === 'ValidationError') {
      const message = Object.values(error.errors).map((item) => item.message).join(', ');
      return res.status(400).json({ success: false, message: message || 'Registration details are invalid.' });
    }
    return next(error);
  }
};
exports.login = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) return res.status(401).json({ success: false, message: 'Email or password is incorrect.' });
    setSession(res, user);
    return res.json({ success: true, data: publicUser(user) });
  } catch (error) { return next(error); }
};
exports.profile = async (req, res, next) => { try { const user = await User.findById(req.user.id); if (!user) return res.status(401).json({ success: false, message: 'Account not found.' }); return res.json({ success: true, data: publicUser(user) }); } catch (error) { return next(error); } };
exports.updatePreferences = async (req, res, next) => {
  try {
    const language = req.body?.preferredUiLanguage;
    if (!['en', 'te', 'hi'].includes(language)) return res.status(400).json({ success: false, message: 'Preferred UI language must be en, te, or hi.' });
    const user = await User.findByIdAndUpdate(req.user.id, { $set: { preferredUiLanguage: language } }, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: 'Account not found.' });
    return res.json({ success: true, data: publicUser(user) });
  } catch (error) { return next(error); }
};
exports.logout = (_req, res) => { res.clearCookie('voicesakhi_token', sessionCookieOptions); return res.json({ success: true }); };

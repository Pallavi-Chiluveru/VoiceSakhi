const jwt = require('jsonwebtoken');
const sameSite = process.env.COOKIE_SAME_SITE || (process.env.NODE_ENV === 'production' ? 'none' : 'lax');
const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || sameSite === 'none',
  sameSite,
  path: '/',
};

module.exports = function authenticate(req, res, next) {
  const token = req.cookies?.voicesakhi_token;
  if (!token) return res.status(401).json({ success: false, message: 'Please log in to continue.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub };
    return next();
  } catch {
    res.clearCookie('voicesakhi_token', sessionCookieOptions);
    return res.status(401).json({ success: false, message: 'Your session expired. Please log in again.' });
  }
};

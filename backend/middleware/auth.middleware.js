const pool = require('../db');
const { verifyAuthToken } = require('../auth');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAuthToken(token);
    if (typeof payload.sub !== 'string') {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    const { rows } = await pool.query(
      'SELECT id, name, email, phone, city, role, created_at FROM users WHERE id = $1',
      [payload.sub]
    );

    if (!rows[0]) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    req.user = rows[0];
    req.token = token;
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
    console.error('Auth middleware error:', err);
    return res.status(500).json({ success: false, message: 'Authentication error' });
  }
};

module.exports = authMiddleware;

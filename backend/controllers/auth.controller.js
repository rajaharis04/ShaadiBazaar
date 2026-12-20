// ============================================================
// AUTH CONTROLLER — Register, Login, Logout, OTP Verify, Admin
// ============================================================

const bcrypt = require('bcryptjs');
const pool = require('../db');
const { signAuthToken } = require('../auth');
const { generateOTP, saveOTP, verifyOTP, sendOTPEmail } = require('../services/otp.service');

const USER_COLUMNS = 'id, name, email, phone, city, role, created_at';

const sendOtp = async (req, res) => {
  try {
    const { email, name } = req.body;

    if (!email || !name) {
      return res.status(400).json({ success: false, message: 'Name and email are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const { rows } = await pool.query('SELECT 1 FROM users WHERE email = $1', [normalizedEmail]);
    if (rows.length) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    const otp = generateOTP();
    saveOTP(normalizedEmail, otp);
    await sendOTPEmail(email, otp, name);

    res.json({ success: true, message: 'OTP sent to your email address' });
  } catch (err) {
    console.error('Send OTP error:', err);
    res.status(500).json({ success: false, message: 'Failed to send OTP. Please try again.' });
  }
};

const register = async (req, res) => {
  try {
    const { name, email, password, phone, city, otp } = req.body;

    if (!name || !email || !password || !otp) {
      return res.status(400).json({ success: false, message: 'All fields including OTP are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (!verifyOTP(normalizedEmail, otp)) {
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP. Please request a new one.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, phone, city, role)
       VALUES ($1, $2, $3, $4, $5, 'customer')
       RETURNING ${USER_COLUMNS}`,
      [name.trim(), normalizedEmail, passwordHash, phone || null, city || null]
    );
    const user = rows[0];

    res.status(201).json({
      success: true,
      message: 'Account created successfully! Email verified.',
      user
    });
  } catch (err) {
    console.error('Register error:', err);
    if (err.code === '23505') {
      return res.status(400).json({ success: false, message: 'This email is already registered. Please sign in.' });
    }
    res.status(500).json({ success: false, message: 'Failed to create account' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await authenticateUser(email, password);
    return res.json({ success: true, message: 'Login successful', token: signAuthToken(user), user });
  } catch (err) {
    if (err.message === 'Invalid credentials') {
      return res.status(401).json({ success: false, message: err.message });
    }
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: 'Login failed' });
  }
};

const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await authenticateUser(email, password);
    if (user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
    }

    return res.json({ success: true, message: 'Admin login successful', token: signAuthToken(user), user });
  } catch (err) {
    if (err.message === 'Invalid credentials') {
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
    }
    console.error('Admin login error:', err);
    return res.status(500).json({ success: false, message: 'Admin login failed' });
  }
};

const logout = async (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
};

const getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

const updateProfile = async (req, res) => {
  try {
    const { name, phone, city } = req.body;
    const { rows } = await pool.query(
      `UPDATE users SET name = COALESCE($1, name), phone = $2, city = $3
       WHERE id = $4 RETURNING ${USER_COLUMNS}`,
      [name?.trim() || null, phone || null, city || null, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'User not found' });
    return res.json({ success: true, message: 'Profile updated', user: rows[0] });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update profile' });
  }
};

async function authenticateUser(email, password) {
  const normalizedEmail = email.toLowerCase().trim();
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, city, role, created_at, password_hash
     FROM users WHERE email = $1`,
    [normalizedEmail]
  );

  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) {
    throw new Error('Invalid credentials');
  }

  const { password_hash: _passwordHash, ...user } = rows[0];
  return user;
}

module.exports = { sendOtp, register, login, adminLogin, logout, getMe, updateProfile };

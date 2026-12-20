require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../db');

async function createAdmin() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name = 'Shaadi Bazaar Admin' } = process.env;
  if (!email || !password || password.length < 12) {
    throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in backend/.env');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = 'admin'
     RETURNING id, email, role`,
    [name.trim(), email.toLowerCase().trim(), passwordHash]
  );
  console.log(`Admin account ready: ${rows[0].email}`);
}

createAdmin()
  .catch((err) => {
    console.error('Unable to create admin account:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

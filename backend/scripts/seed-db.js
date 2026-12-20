require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../db');

async function seedDatabase() {
  const seed = fs.readFileSync(path.join(__dirname, '../../database/seed.sql'), 'utf8');
  await pool.query(seed);
  console.log('Development seed data loaded.');
}

seedDatabase()
  .catch((err) => {
    console.error('Database seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

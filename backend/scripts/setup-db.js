require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../db');

async function setupDatabase() {
  const schema = fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8');
  await pool.query(schema);
  console.log('PostgreSQL schema is ready.');
}

setupDatabase()
  .catch((err) => {
    console.error('Database setup failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

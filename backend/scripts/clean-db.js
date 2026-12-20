require('dotenv').config();
const pool = require('../db');

async function cleanDatabase() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'TRUNCATE reviews, cart_items, order_items, orders, bookings, products, services RESTART IDENTITY CASCADE'
    );
    await client.query("DELETE FROM users WHERE role <> 'admin'");
    await client.query('COMMIT');
    console.log('Local development data cleared; admin accounts were kept.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

cleanDatabase().catch((err) => {
  console.error('Database cleanup failed:', err.message);
  process.exitCode = 1;
});

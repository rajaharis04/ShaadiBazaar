const { Pool } = require('pg');
const withRdsCa = require('./db-connection-string');

const pool = new Pool({
  connectionString: withRdsCa(process.env.DATABASE_URL, process.env.PGSSLROOTCERT),
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

module.exports = pool;

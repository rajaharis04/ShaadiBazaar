const assert = require('node:assert/strict');
const test = require('node:test');
const withRdsCa = require('../db-connection-string');

test('uses the pinned CA and full hostname verification for RDS URLs', () => {
  const connectionString = withRdsCa(
    'postgresql://user:password@db.example.ap-south-1.rds.amazonaws.com:5432/app?sslmode=require',
    '/etc/ssl/aws-rds-global-bundle.pem'
  );
  const url = new URL(connectionString);

  assert.equal(url.searchParams.get('sslmode'), 'verify-full');
  assert.equal(url.searchParams.get('sslrootcert'), '/etc/ssl/aws-rds-global-bundle.pem');
});

test('leaves non-RDS and unconfigured database URLs unchanged', () => {
  const localUrl = 'postgresql://user:password@postgres:5432/app';
  const rdsUrl = 'postgresql://user:password@db.example.ap-south-1.rds.amazonaws.com:5432/app';

  assert.equal(withRdsCa(localUrl, '/etc/ssl/aws-rds-global-bundle.pem'), localUrl);
  assert.equal(withRdsCa(rdsUrl), rdsUrl);
});

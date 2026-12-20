const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
process.env.STORAGE_DRIVER = 'local';
const storage = require('../storage');

test('local uploads keep using the API uploads path', async () => {
  const url = await storage.saveImage(
    { filename: 'image-id.jpg' },
    'http://localhost:5001/'
  );
  assert.equal(url, 'http://localhost:5001/uploads/image-id.jpg');
});

test('S3 storage fails startup validation when required settings are missing', () => {
  const result = spawnSync(process.execPath, [
    '-e',
    "require('./storage').validateStorageConfig()"
  ], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    env: { ...process.env, STORAGE_DRIVER: 's3', S3_BUCKET: '', S3_PUBLIC_BASE_URL: '' }
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /S3_BUCKET and S3_PUBLIC_BASE_URL are required/);
});

const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const app = require('../server');

const server = app.listen(0);
const baseUrl = new Promise((resolve) => {
  server.once('listening', () => {
    resolve(`http://127.0.0.1:${server.address().port}`);
  });
});

after(() => new Promise((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));

test('health endpoint responds without exposing database state', async () => {
  const response = await fetch(`${await baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'ok');
});

test('Prometheus endpoint exposes low-cardinality request metrics', async () => {
  const url = await baseUrl;
  await fetch(`${url}/api/health`);
  const response = await fetch(`${url}/metrics`);
  const metrics = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/plain/);
  assert.match(metrics, /http_requests_total\{method="GET",status_code="200"\}/);
  assert.match(metrics, /http_request_duration_seconds_bucket/);
});

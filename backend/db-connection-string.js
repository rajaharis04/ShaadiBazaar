function withRdsCa(connectionString, caPath) {
  if (!connectionString || !caPath) {
    return connectionString;
  }

  const url = new URL(connectionString);
  if (!url.hostname.endsWith('.rds.amazonaws.com')) {
    return connectionString;
  }

  url.searchParams.set('sslmode', 'verify-full');
  url.searchParams.set('sslrootcert', caPath);
  return url.toString();
}

module.exports = withRdsCa;

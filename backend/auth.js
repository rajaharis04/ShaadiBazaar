const jwt = require('jsonwebtoken');

const JWT_ISSUER = 'shaadi-bazaar-api';

function signAuthToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured');
  }

  return jwt.sign(
    { sub: user.id },
    process.env.JWT_SECRET,
    { expiresIn: '7d', issuer: JWT_ISSUER }
  );
}

function verifyAuthToken(token) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured');
  }

  return jwt.verify(token, process.env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER
  });
}

module.exports = { signAuthToken, verifyAuthToken };

import 'dotenv/config';

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/roman_empire',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
};

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  if (env.nodeEnv === 'production') throw new Error('JWT_SECRET must be set (at least 32 characters) in production');
  env.jwtSecret = env.jwtSecret || 'dev-only-insecure-secret-change-me-please-0000';
  console.warn('[env] JWT_SECRET is missing or short – using an insecure development secret.');
}

export default env;

import mongoose from 'mongoose';
import { HttpError } from '../utils/httpError.js';

const DUPLICATE_MESSAGES = {
  plateKey: 'Another vehicle already has this number plate',
  email: 'This email is already used',
  key: 'Settings already exist',
};

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.details ? { fields: err.details } : {}) });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(err.errors).map(([k, e]) => [k, e.kind === 'ObjectId' || e.name === 'CastError' ? `${k} is not valid` : e.message]));
    return res.status(400).json({ error: Object.values(fields)[0] || 'Invalid data', fields });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `${err.path} is not valid` });
  }
  if (err && err.code === 11000) {
    const key = Object.keys(err.keyPattern || err.keyValue || {})[0];
    return res.status(409).json({ error: DUPLICATE_MESSAGES[key] || 'This record already exists', fields: key ? { [key === 'plateKey' ? 'plate' : key]: DUPLICATE_MESSAGES[key] } : undefined });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server' });
}

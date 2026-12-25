import { Activity } from '../models.js';

// Sends errors from async routes to the error handler
export const h = fn => (req, res, next) => fn(req, res, next).catch(next);

// Stops a request with a status code and a message
export const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

// Keeps only the allowed keys from a request body
export const pick = (source = {}, keys) =>
  Object.fromEntries(keys.filter(k => source[k] !== undefined).map(k => [k, source[k]]));

// Adds an entry to the activity log without blocking the request
export const log = (owner, action, target = '') =>
  Activity.create({ owner, action, target }).catch(console.error);
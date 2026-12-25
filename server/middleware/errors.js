// Turns Mongoose errors into short, readable messages
const clean = err => {
  if (err.name === 'CastError') return `Invalid value for ${err.path}`;
  const messages = Object.values(err.errors).map(e =>
    e.name === 'CastError'
      ? `Invalid value for ${e.path}`
      : e.message.replace(/^Validation failed: [\w.]+: /, '')
  );
  return [...new Set(messages)].join('. ');
};

export function errorHandler(err, req, res, next) {
  if (err.code === 11000) {
    return res.status(409).json({ error: 'That email already has an account' });
  }
  if (['ValidationError', 'CastError'].includes(err.name)) {
    return res.status(400).json({ error: clean(err) });
  }
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error. Try again.' : err.message });
}
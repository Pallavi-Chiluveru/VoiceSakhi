/**
 * Handles requests to unknown routes.
 */
function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

/**
 * Global Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Production responses stay generic, but keep enough server-side context
  // to diagnose failures in the hosting provider logs. Do not log request
  // bodies, headers, or cookies; redact common secret formats from messages.
  if (statusCode >= 500) {
    const diagnosticMessage = String(err.message || '')
      .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[redacted MongoDB URI]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted email]')
      .replace(/(password|passwd|token|secret|api[_-]?key)(\s*[:=]\s*)[^\s,;}"']+/gi, '$1$2[redacted]');
    console.error('Request failed', {
      method: req.method,
      path: req.path,
      error: err.name || 'Error',
      code: err.code,
      detail: diagnosticMessage,
      at: new Date().toISOString(),
    });
  }

  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(', ');
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
    message = 'An unexpected server error occurred.';
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
}

module.exports = {
  notFound,
  errorHandler,
};

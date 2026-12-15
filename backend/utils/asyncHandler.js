// Wrap async Express route handlers so thrown errors reach error middleware cleanly
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;

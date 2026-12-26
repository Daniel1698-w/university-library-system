class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
module.exports = {
  AppError,
  invalid: (message) => new AppError(400, message),
  notFound: (message) => new AppError(404, message),
  conflict: (message) => new AppError(409, message)
};

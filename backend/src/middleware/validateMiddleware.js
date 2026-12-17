const { AppError } = require('../utils/errors');

function requireFields(body, fields) {
  const missing = fields.filter((field) => {
    const val = body[field];
    return val === undefined || val === null || (typeof val === 'string' && val.trim() === '');
  });

  if (missing.length > 0) {
    throw new AppError(`Missing required field(s): ${missing.join(', ')}`, 400);
  }
}

function parsePositiveInt(value, fieldName = 'id') {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${fieldName} must be a positive integer.`, 400);
  }
  return parsed;
}

function parseNonNegativeNumber(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(`${fieldName} must be a valid non-negative number.`, 400);
  }
  return parsed;
}

module.exports = {
  requireFields,
  parsePositiveInt,
  parseNonNegativeNumber,
};

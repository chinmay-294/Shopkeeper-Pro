const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { prisma } = require('../config/database');
const { AppError } = require('../utils/errors');

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function generateToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function register({ name, email, password, role }) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AppError('Please provide a valid email address.', 400);
  }
  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters long.', 400);
  }

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  // First user ever created becomes ADMIN; subsequent self-registrations are CASHIER (unless created by ADMIN)
  const totalUsers = await prisma.user.count();
  const allowedPublicRoles = ['CASHIER', 'MANAGER'];
  let assignedRole = 'CASHIER';

  if (totalUsers === 0) {
    assignedRole = 'ADMIN';
  } else if (role && allowedPublicRoles.includes(role.toUpperCase())) {
    assignedRole = role.toUpperCase();
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: assignedRole,
      isActive: true,
    },
  });

  const token = generateToken(user);
  return {
    token,
    user: sanitizeUser(user),
  };
}

async function login({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isActive) {
    throw new AppError('This account has been deactivated. Contact an administrator.', 403);
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = generateToken(user);
  return {
    token,
    user: sanitizeUser(user),
  };
}

async function getProfile(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  return sanitizeUser(user);
}

async function listUsers() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
  });
  return users.map(sanitizeUser);
}

async function createStaffUser({ name, email, password, role }) {
  const normalizedEmail = email.trim().toLowerCase();
  const validRoles = ['ADMIN', 'MANAGER', 'CASHIER'];
  const normalizedRole = (role || 'CASHIER').toUpperCase();
  if (!validRoles.includes(normalizedRole)) {
    throw new AppError(`Role must be one of: ${validRoles.join(', ')}`, 400);
  }
  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters long.', 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: normalizedRole,
      isActive: true,
    },
  });
  return sanitizeUser(user);
}

async function updateUser(id, { role, isActive, name }, currentUserId) {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('User not found.', 404);
  }

  if (id === currentUserId && isActive === false) {
    throw new AppError('You cannot deactivate your own active account.', 400);
  }

  const data = {};
  if (name !== undefined) data.name = name.trim();
  if (role !== undefined) {
    const validRoles = ['ADMIN', 'MANAGER', 'CASHIER'];
    const normalizedRole = role.toUpperCase();
    if (!validRoles.includes(normalizedRole)) {
      throw new AppError(`Role must be one of: ${validRoles.join(', ')}`, 400);
    }
    data.role = normalizedRole;
  }
  if (isActive !== undefined) data.isActive = Boolean(isActive);

  const updated = await prisma.user.update({ where: { id }, data });
  return sanitizeUser(updated);
}

module.exports = {
  register,
  login,
  getProfile,
  listUsers,
  createStaffUser,
  updateUser,
};

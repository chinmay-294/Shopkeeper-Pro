const express = require('express');
const authController = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', authController.register);
router.post('/login', authController.login);
router.get('/me', authenticate, authController.getProfile);

router.get('/users', authenticate, authorize('ADMIN'), authController.listUsers);
router.post('/users', authenticate, authorize('ADMIN'), authController.createStaffUser);
router.patch('/users/:id', authenticate, authorize('ADMIN'), authController.updateUser);

module.exports = router;

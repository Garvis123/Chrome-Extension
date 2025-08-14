import express from 'express';
import authController from '../controllers/authController.js';

const { googleAuth, verifyToken, logout } = authController;

const router = express.Router();

// Google OAuth login
router.post('/google', googleAuth);

// Token verification
router.post('/verify',verifyToken);

// Logout
router.post('/logout',logout);

export default router;
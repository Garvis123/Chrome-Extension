import express from 'express';
import { getUserProfile, updateUserProfile, updateMobileNumber, updatePreferences } from '../controllers/userController.js';
import authenticate from '../middleware/auth.js';

const router = express.Router();

// Get user profile (requires authentication)
router.get('/profile', authenticate, getUserProfile);

// Update user profile (requires authentication)
router.put('/profile', authenticate, updateUserProfile);

// Update user mobile number
router.patch('/mobile', authenticate, updateMobileNumber);

// Update user preferences
router.patch('/preferences', authenticate, updatePreferences);

export default router;
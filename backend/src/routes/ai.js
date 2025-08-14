import express from 'express';
import { generateAutofillSuggestion, generateBulkSuggestions } from '../controllers/aiController.js';
import authenticate from '../middleware/auth.js';

const router = express.Router();

// Add request logging middleware
router.use((req, res, next) => {
  console.log(`🤖 AI Route: ${req.method} ${req.originalUrl}`);
  console.log('🔍 Body:', JSON.stringify(req.body, null, 2));
  next();
});

// Routes without authentication (for testing)
router.post('/suggestion', generateAutofillSuggestion);
router.post('/bulk-suggestions', generateBulkSuggestions);

// If you want to add authentication later, use these instead:
// router.post('/suggestion', authenticate, generateAutofillSuggestion);
// router.post('/bulk-suggestions', authenticate, generateBulkSuggestions);

// Test route for AI controller
router.get('/test', (req, res) => {
  console.log('🧪 AI Test endpoint hit');
  res.json({ 
    success: true, 
    message: 'AI controller is working',
    geminiApiKey: process.env.GEMINI_API_KEY ? '✅ Present' : '❌ Missing'
  });
});

export default router;
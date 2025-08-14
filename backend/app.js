import express from 'express';
import cors from 'cors';
import connectDB from './src/config/database.js';
import dotenv from 'dotenv';

dotenv.config();
const app = express();

connectDB();

const allowedOrigins = [
  /^chrome-extension:\/\/.*/,
  /^moz-extension:\/\/.*/,
  'http://localhost:3000',
  'http://localhost:5173',
  'https://www.roboform.com'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    const isAllowed = allowedOrigins.some(o =>
      o instanceof RegExp ? o.test(origin) : o === origin
    );
    isAllowed ? callback(null, true) : callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ADD THIS TEST ENDPOINT
app.get('/api/test', (req, res) => {
  console.log('🧪 Test endpoint hit');
  res.status(200).json({ 
    success: true, 
    message: 'Backend connection successful',
    timestamp: new Date().toISOString(),
    geminiApiKey: process.env.GEMINI_API_KEY ? '✅ Present' : '❌ Missing'
  });
});

// Monkey-patch router methods for debug logging
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'options'];
function patchRouter(router, fileName) {
  METHODS.forEach(method => {
    const orig = router[method];
    router[method] = function (path, ...handlers) {
      console.log(`📌 Registering route [${method.toUpperCase()}] from ${fileName} → "${path}"`);
      return orig.call(this, path, ...handlers);
    };
  });
  return router;
}

async function loadRoutes() {
  try {
    const authRoutes = patchRouter(express.Router(), 'auth.js');
    (await import('./src/routes/auth.js')).default.stack?.forEach?.(()=>{}); // force load
    app.use('/api/auth', (await import('./src/routes/auth.js')).default);
    console.log('✅ Auth routes loaded');
  } catch (err) {
    console.error('❌ Error loading auth routes:', err.message);
  }

  try {
    const userRoutes = patchRouter(express.Router(), 'user.js');
    app.use('/api/user', (await import('./src/routes/user.js')).default);
    console.log('✅ User routes loaded');
  } catch (err) {
    console.error('❌ Error loading user routes:', err.message);
  }

  try {
    const aiRoutes = patchRouter(express.Router(), 'ai.js');
    app.use('/api/ai', (await import('./src/routes/ai.js')).default);
    console.log('✅ AI routes loaded');
  } catch (err) {
    console.error('❌ Error loading AI routes:', err.message);
  }
}

loadRoutes().then(() => {
  // Add request logging middleware
  app.use((req, res, next) => {
    console.log(`🌐 ${req.method} ${req.path} - Origin: ${req.get('Origin') || 'none'}`);
    next();
  });

  app.use((err, req, res, next) => {
    console.error('Express error:', err.stack);
    res.status(500).json({ success: false, message: err.message });
  });

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📡 Test endpoint: http://localhost:${PORT}/api/test`);
    console.log(`🔑 Gemini API Key: ${process.env.GEMINI_API_KEY ? '✅ Present' : '❌ Missing'}`);
  });
});
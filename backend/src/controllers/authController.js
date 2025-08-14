import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import Users from "../models/users.js";

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

// Google OAuth login/signup
const googleAuth = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Google token is required'
      });
    }

    // For Chrome extension, we need to validate the access token differently
    let userInfo;
    try {
      // Validate Chrome extension OAuth token
      const response = await fetch(`https://www.googleapis.com/oauth2/v2/userinfo?access_token=${token}`);
      
      if (!response.ok) {
        throw new Error('Invalid token');
      }
      
      userInfo = await response.json();
    } catch (error) {
      console.error('Token validation error:', error);
      return res.status(401).json({
        success: false,
        message: 'Invalid Google token'
      });
    }

    const { id: googleId, email, name, picture } = userInfo;

    // Check if user exists
    let user = await Users.findOne({ $or: [{ googleId }, { email }] });

    if (!user) {
      // Create new user
      user = new Users({
        googleId,
        email,
        name,
        picture,
        lastLogin: new Date()
      });
      await user.save();
    } else {
      // Update user info and last login
      user.name = name;
      user.picture = picture;
      user.lastLogin = new Date();
      
      // Update googleId if it was missing
      if (!user.googleId) {
        user.googleId = googleId;
      }
      
      await user.save();
    }

    // Generate JWT token
    const authToken = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: 'Authentication successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          picture: user.picture,
          preferences: user.preferences
        },
        token: authToken
      }
    });

  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({
      success: false,
      message: 'Authentication failed',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

// Verify JWT token
const verifyToken = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Token is required'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await Users.findById(decoded.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          picture: user.picture,
          preferences: user.preferences
        }
      }
    });

  } catch (error) {
    console.error('Token verification error:', error);
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Token verification failed'
    });
  }
};

// Logout
const logout = async (req, res) => {
  try {
    // In a stateless JWT system, logout is handled on the client side
    // But we can blacklist tokens if needed in the future
    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed'
    });
  }
};

export default {
  googleAuth,
  verifyToken,
  logout
};
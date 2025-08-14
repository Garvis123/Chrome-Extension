import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  googleId: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },
  name: {
    type: String,
    required: true
  },
  picture: {
    type: String
  },
  mobile: {
    type: String,
    default: ''
  },
  preferences: {
    autoFillEnabled: {
      type: Boolean,
      default: true
    },
    aiSuggestionsEnabled: {
      type: Boolean,
      default: true
    },
    defaultCountry: {
      type: String,
      default: 'US'
    }
  },
  lastLogin: {
    type: Date,
    default: Date.now
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for faster queries
// userSchema.index({ googleId: 1 });
// userSchema.index({ email: 1 });

// Pre-save middleware
userSchema.pre('save', function(next) {
  this.lastLogin = new Date();
  next();
});

// Instance methods
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.__v;
  return user;
};

export default mongoose.model('Users', userSchema);
import Users from "../models/users.js";

const getUserProfile = async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user._id,
          name: req.user.name,
          email: req.user.email,
          mobile: req.user.mobile,
          picture: req.user.picture,
          preferences: req.user.preferences,
          createdAt: req.user.createdAt,
          lastLogin: req.user.lastLogin
        }
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile'
    });
  }
};

const updateUserProfile = async (req, res) => {
  try {
    const { mobile } = req.body;
    
    const user = await Users.findByIdAndUpdate(
      req.user._id,
      { mobile },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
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
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile'
    });
  }
};

const updateMobileNumber = async (req, res) => {
  try {
    const { mobile } = req.body;
    
    const user = await Users.findByIdAndUpdate(
      req.user._id,
      { mobile },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Mobile number updated successfully',
      data: { mobile: user.mobile }
    });
  } catch (error) {
    console.error('Update mobile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update mobile number'
    });
  }
};

const updatePreferences = async (req, res) => {
  try {
    const { preferences } = req.body;
    
    const user = await Users.findByIdAndUpdate(
      req.user._id,
      { preferences },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Preferences updated successfully',
      data: { preferences: user.preferences }
    });
  } catch (error) {
    console.error('Update preferences error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update preferences'
    });
  }
};

export {
  getUserProfile,
  updateUserProfile,
  updateMobileNumber,
  updatePreferences
};
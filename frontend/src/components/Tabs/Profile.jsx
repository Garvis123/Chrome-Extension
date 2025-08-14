import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { StorageService } from '../../services/storage';

const Profile = ({ user }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    mobile: user?.mobile || ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    setFormData({
      name: user?.name || '',
      email: user?.email || '',
      mobile: user?.mobile || ''
    });
  }, [user]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      setMessage({ type: '', text: '' });

      // Validate mobile number
      if (formData.mobile && !/^\+?[\d\s\-\(\)]+$/.test(formData.mobile)) {
        setMessage({ type: 'error', text: 'Please enter a valid mobile number' });
        return;
      }

      // Update mobile number if changed
      if (formData.mobile !== user.mobile) {
        const response = await ApiService.updateMobileNumber(formData.mobile);
        if (!response.success) {
          throw new Error(response.message || 'Failed to update mobile number');
        }

        // Update cached user data
        const updatedUser = { ...user, mobile: formData.mobile };
        await StorageService.setUser(updatedUser);
      }

      setMessage({ type: 'success', text: 'Profile updated successfully!' });
      setIsEditing(false);

    } catch (error) {
      console.error('Error updating profile:', error);
      setMessage({ type: 'error', text: error.message || 'Failed to update profile' });
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      name: user?.name || '',
      email: user?.email || '',
      mobile: user?.mobile || ''
    });
    setIsEditing(false);
    setMessage({ type: '', text: '' });
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return (
    <div className="p-4 space-y-4">
      {/* Profile Header */}
      <div className="flex items-center space-x-4 pb-4 border-b border-gray-200">
        <img
          src={user?.picture || '/icons/icon48.png'}
          alt="Profile"
          className="w-16 h-16 rounded-full border-2 border-gray-200"
        />
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-gray-900">{user?.name}</h2>
          <p className="text-sm text-gray-500">{user?.email}</p>
          <div className="flex items-center mt-1">
            <div className="w-2 h-2 bg-green-400 rounded-full mr-2"></div>
            <span className="text-xs text-green-600">Active</span>
          </div>
        </div>
      </div>

      {/* Message */}
      {message.text && (
        <div className={`p-3 rounded-md ${
          message.type === 'success' 
            ? 'bg-green-50 border border-green-200 text-green-700'
            : 'bg-red-50 border border-red-200 text-red-700'
        }`}>
          <div className="flex items-center">
            {message.type === 'success' ? (
              <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            )}
            <span className="text-sm">{message.text}</span>
          </div>
        </div>
      )}

      {/* Profile Information */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-gray-700">Profile Information</h3>
          {!isEditing && (
            <button
              onClick={() => setIsEditing(true)}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              Edit
            </button>
          )}
        </div>

        <div className="space-y-3">
          {/* Name Field */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Full Name
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              disabled={!isEditing}
              className={`w-full px-3 py-2 text-sm border rounded-md transition-colors ${
                isEditing 
                  ? 'border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500' 
                  : 'border-transparent bg-gray-50 text-gray-600'
              }`}
            />
          </div>

          {/* Email Field */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Email Address
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              disabled={true}
              className="w-full px-3 py-2 text-sm border border-transparent bg-gray-50 text-gray-600 rounded-md cursor-not-allowed"
            />
            <p className="text-xs text-gray-500 mt-1">
              Email cannot be changed as it's linked to your Google account
            </p>
          </div>

          {/* Mobile Field */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Mobile Number
            </label>
            <input
              type="tel"
              name="mobile"
              value={formData.mobile}
              onChange={handleInputChange}
              disabled={!isEditing}
              placeholder={isEditing ? "Enter your mobile number" : "Not provided"}
              className={`w-full px-3 py-2 text-sm border rounded-md transition-colors ${
                isEditing 
                  ? 'border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500' 
                  : 'border-transparent bg-gray-50 text-gray-600'
              }`}
            />
          </div>
        </div>

        {/* Action Buttons */}
        {isEditing && (
          <div className="flex space-x-2 pt-2">
            <button
              onClick={handleSave}
              disabled={loading}
              className="flex-1 bg-blue-600 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <div className="flex items-center justify-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Saving...
                </div>
              ) : (
                'Save Changes'
              )}
            </button>
            <button
              onClick={handleCancel}
              disabled={loading}
              className="flex-1 bg-gray-100 text-gray-700 py-2 px-3 rounded-md text-sm font-medium hover:bg-gray-200 disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Account Information */}
      <div className="space-y-3 pt-4 border-t border-gray-200">
        <h3 className="text-sm font-medium text-gray-700">Account Information</h3>
        
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <span className="text-gray-500">Member Since</span>
            <p className="font-medium text-gray-900 mt-1">
              {user?.createdAt ? formatDate(user.createdAt) : 'N/A'}
            </p>
          </div>
          <div>
            <span className="text-gray-500">Last Login</span>
            <p className="font-medium text-gray-900 mt-1">
              {user?.lastLogin ? formatDate(user.lastLogin) : 'N/A'}
            </p>
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
          <div className="flex items-start">
            <svg className="w-4 h-4 text-blue-600 mt-0.5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
            <div>
              <p className="text-xs font-medium text-blue-800">Data Security</p>
              <p className="text-xs text-blue-600 mt-1">
                Your data is encrypted and stored securely. We only use it to provide autofill functionality.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
import React, { useState, useEffect } from 'react';
import { StorageService } from '../../services/storage';

const Settings = ({ user, onLogout }) => {
  const [preferences, setPreferences] = useState({
    autoFillEnabled: true,
    aiSuggestionsEnabled: true,
    defaultCountry: 'US',
    showNotifications: true,
    highlightFields: true
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [stats, setStats] = useState(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmAction, setConfirmAction] = useState('');

  useEffect(() => {
    loadPreferences();
    loadStats();
  }, []);

  const loadPreferences = async () => {
    try {
      const prefs = await StorageService.getPreferences();
      setPreferences(prefs);
    } catch (error) {
      console.error('Error loading preferences:', error);
    }
  };

  const loadStats = async () => {
    try {
      const statistics = await StorageService.getStats();
      setStats(statistics);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const handlePreferenceChange = async (key, value) => {
    try {
      const newPreferences = { ...preferences, [key]: value };
      setPreferences(newPreferences);
      
      await StorageService.setPreferences(newPreferences);
      
      // Notify content scripts about preference changes
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          chrome.tabs.sendMessage(tab.id, {
            type: 'PREFERENCES_UPDATED',
            preferences: newPreferences
          }).catch(() => {
            // Ignore errors for tabs without content scripts
          });
        });
      });

      setMessage({ type: 'success', text: 'Settings updated successfully!' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      console.error('Error updating preference:', error);
      setMessage({ type: 'error', text: 'Failed to update settings' });
    }
  };

  const handleConfirmAction = (action) => {
    setConfirmAction(action);
    setShowConfirmDialog(true);
  };

  const executeAction = async () => {
    try {
      setLoading(true);
      setShowConfirmDialog(false);

      switch (confirmAction) {
        case 'resetStats':
          await StorageService.resetStats();
          await loadStats();
          setMessage({ type: 'success', text: 'Statistics reset successfully!' });
          break;

        case 'clearCache':
          await StorageService.clearFormCache();
          setMessage({ type: 'success', text: 'Cache cleared successfully!' });
          break;

        case 'clearAllData':
          await StorageService.clearAllData();
          setMessage({ type: 'success', text: 'All data cleared successfully!' });
          break;

        case 'logout':
          await onLogout();
          break;
      }
    } catch (error) {
      console.error(`Error executing ${confirmAction}:`, error);
      setMessage({ type: 'error', text: 'Action failed. Please try again.' });
    } finally {
      setLoading(false);
      setConfirmAction('');
    }
  };

  const exportData = async () => {
    try {
      const data = await StorageService.exportData();
      if (data) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `smart-autofill-backup-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        setMessage({ type: 'success', text: 'Data exported successfully!' });
      }
    } catch (error) {
      console.error('Export error:', error);
      setMessage({ type: 'error', text: 'Failed to export data' });
    }
  };

  const countryOptions = [
    { code: 'US', name: 'United States' },
    { code: 'CA', name: 'Canada' },
    { code: 'UK', name: 'United Kingdom' },
    { code: 'AU', name: 'Australia' },
    { code: 'IN', name: 'India' },
    { code: 'DE', name: 'Germany' },
    { code: 'FR', name: 'France' },
    { code: 'JP', name: 'Japan' }
  ];

  return (
    <div className="p-4 space-y-4">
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

      {/* Autofill Settings */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-gray-700">Autofill Settings</h3>
        
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-medium text-gray-600">Enable Autofill</label>
              <p className="text-xs text-gray-500">Automatically fill form fields when detected</p>
            </div>
            <button
              onClick={() => handlePreferenceChange('autoFillEnabled', !preferences.autoFillEnabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                preferences.autoFillEnabled ? 'bg-blue-600' : 'bg-gray-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  preferences.autoFillEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-medium text-gray-600">AI Suggestions</label>
              <p className="text-xs text-gray-500">Use AI to generate smart field suggestions</p>
            </div>
            <button
              onClick={() => handlePreferenceChange('aiSuggestionsEnabled', !preferences.aiSuggestionsEnabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                preferences.aiSuggestionsEnabled ? 'bg-blue-600' : 'bg-gray-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  preferences.aiSuggestionsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-medium text-gray-600">Highlight Fields</label>
              <p className="text-xs text-gray-500">Highlight autofilled form fields</p>
            </div>
            <button
              onClick={() => handlePreferenceChange('highlightFields', !preferences.highlightFields)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                preferences.highlightFields ? 'bg-blue-600' : 'bg-gray-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  preferences.highlightFields ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Default Country</label>
            <select
              value={preferences.defaultCountry}
              onChange={(e) => handlePreferenceChange('defaultCountry', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {countryOptions.map(country => (
                <option key={country.code} value={country.code}>
                  {country.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">
              Used for phone number and address formatting
            </p>
          </div>
        </div>
      </div>

      {/* Statistics */}
      {stats && (
        <div className="space-y-3 pt-4 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-700">Usage Statistics</h3>
            <button
              onClick={() => handleConfirmAction('resetStats')}
              className="text-xs text-red-600 hover:text-red-700 font-medium"
            >
              Reset
            </button>
          </div>
          
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-blue-50 rounded p-2 text-center">
              <div className="font-bold text-blue-600">{stats.formsDetected}</div>
              <div className="text-blue-600">Forms</div>
            </div>
            <div className="bg-green-50 rounded p-2 text-center">
              <div className="font-bold text-green-600">{stats.fieldsAutofilled}</div>
              <div className="text-green-600">Fields</div>
            </div>
            <div className="bg-purple-50 rounded p-2 text-center">
              <div className="font-bold text-purple-600">{stats.aiSuggestions}</div>
              <div className="text-purple-600">AI Uses</div>
            </div>
          </div>
        </div>
      )}

      {/* Data Management */}
      <div className="space-y-3 pt-4 border-t border-gray-200">
        <h3 className="text-sm font-medium text-gray-700">Data Management</h3>
        
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={exportData}
            className="flex items-center justify-center px-3 py-2 bg-blue-50 text-blue-700 text-xs font-medium rounded-md hover:bg-blue-100 transition-colors"
          >
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
            </svg>
            Export Data
          </button>
          
          <button
            onClick={() => handleConfirmAction('clearCache')}
            className="flex items-center justify-center px-3 py-2 bg-gray-50 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-100 transition-colors"
          >
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            Clear Cache
          </button>
        </div>
        
        <button
          onClick={() => handleConfirmAction('clearAllData')}
          className="w-full px-3 py-2 bg-red-50 text-red-700 text-xs font-medium rounded-md hover:bg-red-100 transition-colors"
        >
          Clear All Data
        </button>
      </div>

      {/* Account Actions */}
      <div className="pt-4 border-t border-gray-200">
        <button
          onClick={() => handleConfirmAction('logout')}
          className="w-full flex items-center justify-center px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-md hover:bg-red-700 transition-colors"
        >
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          Sign Out
        </button>
      </div>

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-4 w-80">
            <h4 className="text-lg font-medium text-gray-900 mb-2">
              Confirm Action
            </h4>
            <p className="text-sm text-gray-600 mb-4">
              {confirmAction === 'resetStats' && 'This will reset all usage statistics. This action cannot be undone.'}
              {confirmAction === 'clearCache' && 'This will clear all cached form data. This action cannot be undone.'}
              {confirmAction === 'clearAllData' && 'This will clear all extension data including preferences and statistics. This action cannot be undone.'}
              {confirmAction === 'logout' && 'Are you sure you want to sign out? Your local data will be cleared.'}
            </p>
            <div className="flex space-x-2">
              <button
                onClick={executeAction}
                disabled={loading}
                className="flex-1 bg-red-600 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {loading ? 'Processing...' : 'Confirm'}
              </button>
              <button
                onClick={() => setShowConfirmDialog(false)}
                disabled={loading}
                className="flex-1 bg-gray-100 text-gray-700 py-2 px-3 rounded-md text-sm font-medium hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
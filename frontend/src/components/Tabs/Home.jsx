import React, { useState, useEffect } from 'react';
import { storageService } from '../../services/storage';

const Home = ({ user }) => {
  const [stats, setStats] = useState({
    formsDetected: 0,
    fieldsAutofilled: 0,
    aiSuggestions: 0
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [isEnabled, setIsEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadStats();
    loadRecentActivity();
    checkExtensionStatus();
  }, []);

  const loadStats = async () => {
    try {
      const storedStats = await storageService.getStats();
      if (storedStats) {
        setStats(storedStats);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const loadRecentActivity = async () => {
    try {
      const activity = await storageService.getRecentActivity();
      setRecentActivity(activity || []);
    } catch (error) {
      console.error('Error loading recent activity:', error);
    }
  };

  const checkExtensionStatus = async () => {
    try {
      const preferences = await storageService.getPreferences();
      setIsEnabled(preferences?.autoFillEnabled ?? true);
    } catch (error) {
      console.error('Error checking extension status:', error);
    }
  };

  const toggleExtension = async () => {
    try {
      const newStatus = !isEnabled;
      setIsEnabled(newStatus);
      
      await storageService.setPreference('autoFillEnabled', newStatus);
      
      // Notify content scripts about the status change
      const tabs = await chrome.tabs.query({});
      
      for (const tab of tabs) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'TOGGLE_AUTOFILL',
            enabled: newStatus
          });
        } catch (error) {
          // Ignore errors for tabs that don't have content scripts
          console.debug('Could not send message to tab:', tab.id);
        }
      }
      
      await storageService.addActivity({
        action: `Autofill ${newStatus ? 'enabled' : 'disabled'}`,
        time: new Date().toLocaleTimeString()
      });
      
      loadRecentActivity();
    } catch (error) {
      console.error('Error toggling extension:', error);
    }
  };

  const testAutofill = async () => {
    setIsLoading(true);
    
    try {
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab) {
        alert('No active tab found');
        return;
      }

      console.log('Sending test autofill message to tab:', tab.id);
      console.log('User data to send:', user);

      // Send message to content script
      const response = await chrome.tabs.sendMessage(tab.id, {
        type: 'TEST_AUTOFILL',
        userData: {
          name: user?.name || '',
          email: user?.email || '',
          mobile: user?.mobile || user?.phone || ''
        }
      });

      console.log('Response from content script:', response);

      if (response?.success) {
        // Update stats
        await storageService.incrementStat('totalSessions');
        await storageService.addActivity({
          action: `Autofill tested on ${tab.url}`,
          time: new Date().toLocaleTimeString()
        });
        
        // Reload data
        loadStats();
        loadRecentActivity();
      }

    } catch (error) {
      console.error('Error testing autofill:', error);
      
      if (error.message.includes('Could not establish connection')) {
        alert('Content script not loaded on this page. Try refreshing the page and try again.');
      } else {
        alert('Error testing autofill: ' + error.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const resetStats = async () => {
    try {
      await storageService.resetStats();
      setStats({
        formsDetected: 0,
        fieldsAutofilled: 0,
        aiSuggestions: 0
      });
      
      await storageService.addActivity({
        action: 'Statistics reset',
        time: new Date().toLocaleTimeString()
      });
      
      loadRecentActivity();
    } catch (error) {
      console.error('Error resetting stats:', error);
    }
  };

  const openExtensionsPage = () => {
    chrome.tabs.create({ url: 'chrome://extensions/' });
  };

  return (
    <div className="p-4 space-y-4 max-w-sm">
      {/* User Info */}
      {user && (
        <div className="bg-gray-50 rounded-lg p-3 text-center">
          <div className="text-sm font-medium text-gray-900">{user.name}</div>
          <div className="text-xs text-gray-600">{user.email}</div>
        </div>
      )}

      {/* Status Card */}
      <div className={`rounded-lg p-4 ${isEnabled ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className={`w-3 h-3 rounded-full mr-3 ${isEnabled ? 'bg-green-400' : 'bg-red-400'}`}></div>
            <div>
              <h3 className={`text-sm font-medium ${isEnabled ? 'text-green-800' : 'text-red-800'}`}>
                Autofill is {isEnabled ? 'Active' : 'Disabled'}
              </h3>
              <p className={`text-xs ${isEnabled ? 'text-green-600' : 'text-red-600'}`}>
                {isEnabled ? 'Forms will be automatically detected and filled' : 'Click to enable autofill functionality'}
              </p>
            </div>
          </div>
          <button
            onClick={toggleExtension}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              isEnabled 
                ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                : 'bg-red-100 text-red-700 hover:bg-red-200'
            }`}
          >
            {isEnabled ? 'Disable' : 'Enable'}
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-blue-50 rounded-lg p-3 text-center">
          <div className="text-lg font-bold text-blue-600">{stats.formsDetected}</div>
          <div className="text-xs text-blue-600">Forms Detected</div>
        </div>
        <div className="bg-green-50 rounded-lg p-3 text-center">
          <div className="text-lg font-bold text-green-600">{stats.fieldsAutofilled}</div>
          <div className="text-xs text-green-600">Fields Filled</div>
        </div>
        <div className="bg-purple-50 rounded-lg p-3 text-center">
          <div className="text-lg font-bold text-purple-600">{stats.aiSuggestions}</div>
          <div className="text-xs text-purple-600">AI Suggestions</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium text-gray-700">Quick Actions</h4>
        
        <button
          onClick={testAutofill}
          disabled={isLoading || !user}
          className={`w-full flex items-center justify-center px-4 py-2 text-white text-sm font-medium rounded-md transition-colors ${
            isLoading || !user
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isLoading ? (
            <>
              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Testing...
            </>
          ) : (
            <>
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Test Autofill on Current Page
            </>
          )}
        </button>
        
        {!user && (
          <div className="text-xs text-red-600 text-center">
            Please sign in to test autofill
          </div>
        )}
        
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={openExtensionsPage}
            className="flex items-center justify-center px-3 py-2 bg-gray-100 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-200 transition-colors"
          >
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            </svg>
            Extensions
          </button>
          
          <button
            onClick={resetStats}
            className="flex items-center justify-center px-3 py-2 bg-gray-100 text-gray-700 text-xs font-medium rounded-md hover:bg-gray-200 transition-colors"
          >
            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Reset Stats
          </button>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="space-y-2">
        <h4 className="text-sm font-medium text-gray-700">Recent Activity</h4>
        <div className="bg-gray-50 rounded-lg p-3 max-h-32 overflow-y-auto">
          {recentActivity.length > 0 ? (
            <div className="space-y-2">
              {recentActivity.slice(0, 5).map((activity, index) => (
                <div key={activity.id || index} className="flex items-center text-xs text-gray-600">
                  <div className="w-2 h-2 bg-blue-400 rounded-full mr-2 flex-shrink-0"></div>
                  <span className="flex-1 truncate">{activity.action}</span>
                  <span className="text-gray-400 ml-2">{activity.time}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500 text-center py-2">
              No recent activity. Start using autofill to see your activity here!
            </p>
          )}
        </div>
      </div>

      {/* Debug Info (remove in production) */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-xs">
        <div className="text-yellow-800 font-medium mb-1">Debug Info:</div>
        <div className="text-yellow-700">
          • User: {user ? '✅ Logged in' : '❌ Not logged in'}<br/>
          • Extension: {isEnabled ? '✅ Enabled' : '❌ Disabled'}<br/>
          • Forms: {stats.formsDetected} detected
        </div>
      </div>
    </div>
  );
};

export default Home;
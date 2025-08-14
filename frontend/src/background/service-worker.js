// background.js - Service Worker for Chrome Extension
class BackgroundService {
  constructor() {
    this.API_BASE_URL = 'http://localhost:3000/api';
    this.REQUEST_TIMEOUT = 45000; // 45 seconds
    this.setupEventListeners();
    this.initializeExtension();
  }

 setupEventListeners() {
    try {
      chrome.runtime.onInstalled.addListener(this.handleInstalled.bind(this));
      chrome.tabs.onUpdated.addListener(this.handleTabUpdated.bind(this));
      
      // CRITICAL FIX: Proper async message handling
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        // Handle async operations properly
        this.handleMessage(request, sender, sendResponse);
        return true; // Keep message channel open for async response
      });
      
      if (chrome.identity && chrome.identity.onSignInChanged) {
        chrome.identity.onSignInChanged.addListener(this.handleSignInChanged.bind(this));
      }
      chrome.alarms.onAlarm.addListener(this.handleAlarm.bind(this));
    } catch (error) {
      console.error('Error setting up event listeners:', error);
    }
  }

  async initializeExtension() {
    try {
      const result = await chrome.storage.local.get(['preferences', 'stats']);
      if (!result.preferences) {
        await chrome.storage.local.set({
          preferences: {
            autoFillEnabled: true,
            aiSuggestionsEnabled: true,
            defaultCountry: 'US'
          }
        });
      }
      if (!result.stats) {
        await chrome.storage.local.set({
          stats: { formsDetected: 0, fieldsAutofilled: 0, aiSuggestions: 0 }
        });
      }
      chrome.alarms.create('maintenance', { periodInMinutes: 60 });
      chrome.alarms.create('keepAlive', { delayInMinutes: 1, periodInMinutes: 1 });
      console.log('Smart Autofill Extension initialized');
    } catch (error) {
      console.error('Extension initialization error:', error);
    }
  }

  handleInstalled(details) {
    try {
      if (details.reason === 'install') {
        this.showWelcomeNotification();
        this.openWelcomePage();
      } else if (details.reason === 'update') {
        console.log('Extension updated to version:', chrome.runtime.getManifest().version);
      }
    } catch (error) {
      console.error('Handle installed error:', error);
    }
  }

  handleTabUpdated(tabId, changeInfo, tab) {
    try {
      if (changeInfo.status === 'complete' && tab.url) {
        this.injectContentScriptIfNeeded(tabId, tab.url);
      }
    } catch (error) {
      console.error('Handle tab updated error:', error);
    }
  }

   async handleMessage(request, sender, sendResponse) {
    try {
      console.log('🔥 Background received message:', request.type);
      
      switch (request.type) {
        case 'API_REQUEST':
          // Don't await here, let the async function handle it
          this.handleApiRequest(request, sendResponse);
          break;
        case 'TEST_CONNECTION':
          this.testConnection(sendResponse);
          break;
        case 'GET_USER_DATA':
          const userData = await this.getUserData();
          sendResponse({ success: true, data: userData });
          break;
        case 'GOOGLE_AUTH':
          const authResult = await this.handleGoogleAuth(request.token);
          sendResponse(authResult);
          break;
        case 'LOGOUT':
          await this.handleLogout();
          sendResponse({ success: true });
          break;
        case 'UPDATE_PREFERENCES':
          await this.updatePreferences(request.preferences);
          sendResponse({ success: true });
          break;
        case 'GET_STATS':
          const stats = await this.getStats();
          sendResponse({ success: true, data: stats });
          break;
        case 'CLEAR_DATA':
          await this.clearAllData();
          sendResponse({ success: true });
          break;
        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      console.error('💥 Background message handler error:', error);
      sendResponse({ success: false, error: error.message });
    }
  }


  // Merged from Code 1 - Robust API Request Handling
   async handleApiRequest(request, sendResponse) {
    const startTime = Date.now();
    let timeoutId;
    
    try {
      const { endpoint, options } = request;
      const url = `${this.API_BASE_URL}${endpoint}`;
      
      console.log('🚀 Making API request:', { 
        url, 
        method: options.method,
        hasAuth: !!(options.headers?.Authorization),
        timestamp: new Date().toISOString()
      });

      // Create abort controller for timeout
      const controller = new AbortController();
      
      // Set timeout - longer for AI requests
      const timeout = endpoint.includes('/ai/') ? 60000 : this.REQUEST_TIMEOUT;
      timeoutId = setTimeout(() => {
        console.log('⏰ Request timeout triggered');
        controller.abort();
      }, timeout);

      const fetchOptions = {
        ...options,
        signal: controller.signal,
        mode: 'cors',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        }
      };

      console.log('📡 Fetch options:', {
        method: fetchOptions.method,
        headers: fetchOptions.headers,
        hasBody: !!fetchOptions.body,
        timeout: timeout
      });

      const response = await fetch(url, fetchOptions);
      clearTimeout(timeoutId);
      
      const duration = Date.now() - startTime;
      console.log('📊 Response received:', { 
        status: response.status, 
        duration: `${duration}ms`,
        ok: response.ok 
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      let data;
      const contentType = response.headers.get('content-type');
      
      if (contentType?.includes('application/json')) {
        const textResponse = await response.text();
        console.log('📝 Raw response text:', textResponse.substring(0, 500));
        
        try {
          data = JSON.parse(textResponse);
        } catch (parseError) {
          console.error('JSON parse error:', parseError);
          throw new Error('Invalid JSON response from server');
        }
      } else {
        data = await response.text();
      }

      console.log('✅ API request successful:', {
        hasData: !!data,
        dataType: typeof data,
        dataKeys: data && typeof data === 'object' ? Object.keys(data) : 'not object'
      });

      // Send success response
      sendResponse({ 
        success: true, 
        data, 
        status: response.status,
        duration 
      });

    } catch (error) {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;
      
      console.error('💥 API request failed:', {
        error: error.message,
        name: error.name,
        duration: `${duration}ms`,
        endpoint: request.endpoint
      });

      let errorMessage = error.message;
      let errorType = 'unknown';

      if (error.name === 'AbortError') {
        errorMessage = 'Request timeout - AI server took too long to respond';
        errorType = 'timeout';
      } else if (error.message.includes('Failed to fetch')) {
        errorMessage = 'Cannot connect to server. Please check if backend is running on localhost:3000';
        errorType = 'connection';
      } else if (error.message.includes('CORS')) {
        errorMessage = 'CORS error - check backend configuration';
        errorType = 'cors';
      } else if (error.message.includes('401')) {
        errorMessage = 'Authentication failed';
        errorType = 'auth';
      } else if (error.message.includes('500')) {
        errorMessage = 'Server error - check backend logs';
        errorType = 'server';
      }

      // Send error response
      sendResponse({ 
        success: false, 
        error: errorMessage, 
        errorType, 
        originalError: error.message,
        duration 
      });
    }
  }
  // Merged from Code 1 - Detailed Test Connection
  async testConnection(sendResponse) {
    try {
      console.log('Testing connection to backend...');
      const response = await fetch(`${this.API_BASE_URL}/test`, { method: 'GET', mode: 'cors', headers: { 'Content-Type': 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      sendResponse({ success: true, data: await response.json() });
    } catch (error) {
      console.error('❌ Backend connection failed:', error);
      sendResponse({ success: false, error: 'Cannot connect to backend server', details: error.message });
    }
  }

  handleSignInChanged(account, signedIn) {
    try {
      if (signedIn) console.log('User signed in:', account?.id);
      else { console.log('User signed out'); this.handleLogout(); }
    } catch (error) {
      console.error('Handle sign in changed error:', error);
    }
  }

  handleAlarm(alarm) {
    if (alarm.name === 'maintenance') this.performMaintenance();
    if (alarm.name === 'keepAlive') console.log('Service worker kept alive');
  }

  async injectContentScriptIfNeeded(tabId, url) {
    try {
      if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) return;
      const results = await chrome.scripting.executeScript({ target: { tabId }, func: () => typeof window.autofillManager !== 'undefined' });
      if (!results[0]?.result) {
        await chrome.scripting.executeScript({ target: { tabId }, files: ['content-scripts/autofill.js'] });
      }
    } catch (error) {
      console.debug('Could not inject content script:', error.message);
    }
  }

  async handleGoogleAuth(token) {
    try {
      const response = await fetch(`${this.API_BASE_URL}/auth/google`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const data = await response.json();
      if (data.success) {
        await chrome.storage.local.set({ userData: data.data.user, authToken: data.data.token, loginTime: Date.now() });
        return { success: true, user: data.data.user };
      } else return { success: false, error: data.message };
    } catch (error) {
      console.error('Google auth error:', error);
      return { success: false, error: 'Authentication failed' };
    }
  }

  async handleLogout() {
    try {
      await chrome.storage.local.remove(['userData', 'authToken', 'loginTime']);
      if (chrome.identity?.getAuthToken) {
        const token = await new Promise(resolve => chrome.identity.getAuthToken({ interactive: false }, t => resolve(chrome.runtime.lastError ? null : t)));
        if (token && chrome.identity.removeCachedAuthToken) {
          await new Promise(resolve => chrome.identity.removeCachedAuthToken({ token }, resolve));
        }
      }
      console.log('User logged out successfully');
    } catch (error) {
      console.error('Logout error:', error);
    }
  }

  async getUserData() {
    const result = await chrome.storage.local.get(['userData']);
    return result.userData || null;
  }

  async updatePreferences(preferences) {
    await chrome.storage.local.set({ preferences });
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'PREFERENCES_UPDATED', preferences }).catch(() => {});
    }
  }

  async getStats() {
    const result = await chrome.storage.local.get(['stats']);
    return result.stats || { formsDetected: 0, fieldsAutofilled: 0, aiSuggestions: 0 };
  }

  async clearAllData() {
    await chrome.storage.local.clear();
    await this.initializeExtension();
  }

  showWelcomeNotification() {
    try {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'public/icons/icon48.png',
        title: 'Smart Autofill Extension',
        message: 'Extension installed successfully! Click the extension icon to get started.'
      });
    } catch (error) {
      console.error('Show welcome notification error:', error);
    }
  }

  openWelcomePage() {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
  }

  async performMaintenance() {
    try {
      const result = await chrome.storage.local.get(['recentActivity']);
      const activities = result.recentActivity || [];
      const cutoff = Date.now() - (30 * 24 * 60 * 60 * 1000);
      const filtered = activities.filter(a => a.timestamp > cutoff);
      if (filtered.length !== activities.length) {
        await chrome.storage.local.set({ recentActivity: filtered });
      }
      const tokenResult = await chrome.storage.local.get(['authToken', 'loginTime']);
      if (tokenResult.authToken && tokenResult.loginTime) {
        if (Date.now() - tokenResult.loginTime > 7 * 24 * 60 * 60 * 1000) {
          console.log('Auth token expired, clearing user data');
          await this.handleLogout();
        }
      }
    } catch (error) {
      console.error('Maintenance error:', error);
    }
  }
}

try {
  new BackgroundService();
} catch (error) {
  console.error('Failed to initialize background service:', error);
}

// API service for backend communication
export class ApiService {
  constructor() {
    this.baseURL = 'http://localhost:3000/api';
    this.timeout = 15000; // 15 seconds for AI requests
  }

  // Make authenticated API request with proper CORS handling
  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    
    try {
      const token = await this.getAuthToken();
      
      const config = {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...(token && { 'Authorization': `Bearer ${token}` }),
          ...options.headers
        },
        credentials: 'include', // Important for CORS
        mode: 'cors', // Explicit CORS mode
        ...options
      };

      // Add body if provided
      if (options.body && config.method !== 'GET') {
        config.body = options.body;
      }

      console.log(`Making API request to: ${url}`, {
        method: config.method,
        hasAuth: !!token,
        hasBody: !!config.body
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(url, {
        ...config,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      console.log(`API response from ${endpoint}:`, {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`API Error Response:`, errorText);
        throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
      }

      const result = await response.json();
      console.log(`API success from ${endpoint}:`, result);
      return result;

    } catch (error) {
      if (error.name === 'AbortError') {
        console.error('Request timeout for:', endpoint);
        throw new Error('Request timeout');
      }
      console.error(`API request failed: ${endpoint}`, error);
      throw error;
    }
  }

  // Get stored auth token
  async getAuthToken() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get(['authToken']);
        return result.authToken;
      }
      return null;
    } catch (error) {
      console.error('Error getting auth token:', error);
      return null;
    }
  }

  // Authentication endpoints
  async googleAuth(token) {
    return this.makeRequest('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
  }

  async verifyToken(token) {
    return this.makeRequest('/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
  }

  async logout() {
    return this.makeRequest('/auth/logout', {
      method: 'POST'
    });
  }

  // User management endpoints
  async getUserProfile() {
    return this.makeRequest('/user/profile');
  }

  async updateUserProfile(data) {
    return this.makeRequest('/user/profile', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async updateMobileNumber(mobile) {
    return this.makeRequest('/user/mobile', {
      method: 'PUT',
      body: JSON.stringify({ mobile })
    });
  }

  async updatePreferences(preferences) {
    return this.makeRequest('/user/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences })
    });
  }

  // AI autofill endpoints with enhanced error handling
  async getAutofillSuggestion(fieldName, fieldType, context = {}) {
    try {
      const userProfile = await this.getCachedUserProfile();
      
      console.log('Getting AI suggestion for:', { fieldName, fieldType, context });
      
      return await this.makeRequest('/ai/suggestion', {
        method: 'POST',
        body: JSON.stringify({
          fieldName,
          fieldType,
          context,
          userProfile
        })
      });
    } catch (error) {
      console.error('AI suggestion request failed:', error);
      throw error;
    }
  }

  async getBulkSuggestions(fields, context = {}) {
    try {
      const userProfile = await this.getCachedUserProfile();
      
      console.log('Getting bulk AI suggestions for:', { 
        fieldCount: fields.length, 
        fields: fields.map(f => ({ name: f.name, type: f.type })),
        context 
      });
      
      const result = await this.makeRequest('/ai/bulk-suggestions', {
        method: 'POST',
        body: JSON.stringify({
          fields,
          context,
          userProfile
        })
      });

      console.log('Bulk AI suggestions received:', result);
      return result;

    } catch (error) {
      console.error('Bulk AI suggestions request failed:', error);
      throw error;
    }
  }

  // Helper methods
  async getCachedUserProfile() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get(['userData']);
        return result.userData || {};
      }
      return {};
    } catch (error) {
      console.error('Error getting cached user profile:', error);
      return {};
    }
  }

  // Health check
  async healthCheck() {
    try {
      const response = await fetch(`${this.baseURL.replace('/api', '')}/health`, {
        method: 'GET',
        mode: 'cors',
        credentials: 'include'
      });
      console.log('Health check response:', response.status, response.ok);
      return response.ok;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  // Test connectivity
  async testConnection() {
    try {
      console.log('Testing connection to backend...');
      const response = await fetch(`${this.baseURL.replace('/api', '')}/test`, {
        method: 'GET',
        mode: 'cors',
        credentials: 'include'
      });
      
      if (response.ok) {
        const result = await response.json();
        console.log('Connection test successful:', result);
        return { success: true, data: result };
      } else {
        console.error('Connection test failed:', response.status, response.statusText);
        return { success: false, error: `HTTP ${response.status}` };
      }
    } catch (error) {
      console.error('Connection test error:', error);
      return { success: false, error: error.message };
    }
  }

  // Error handling for common scenarios
  handleApiError(error, context = '') {
    console.error(`API Error in ${context}:`, error);

    if (error.message.includes('timeout')) {
      return {
        success: false,
        error: 'Request timed out. Please check your internet connection.',
        type: 'timeout'
      };
    }

    if (error.message.includes('401')) {
      return {
        success: false,
        error: 'Authentication failed. Please log in again.',
        type: 'auth'
      };
    }

    if (error.message.includes('404')) {
      return {
        success: false,
        error: 'Service not found. Please try again later.',
        type: 'not_found'
      };
    }

    if (error.message.includes('500')) {
      return {
        success: false,
        error: 'Server error. Please try again later.',
        type: 'server'
      };
    }

    if (error.message.includes('CORS')) {
      return {
        success: false,
        error: 'Connection blocked. Please check server configuration.',
        type: 'cors'
      };
    }

    return {
      success: false,
      error: 'An unexpected error occurred: ' + error.message,
      type: 'unknown'
    };
  }

  // Retry mechanism for failed requests
  async retryRequest(requestFn, maxRetries = 3, delay = 1000) {
    let lastError;

    for (let i = 0; i < maxRetries; i++) {
      try {
        console.log(`Attempt ${i + 1}/${maxRetries}`);
        return await requestFn();
      } catch (error) {
        lastError = error;
        console.error(`Attempt ${i + 1} failed:`, error.message);
        
        if (i < maxRetries - 1) {
          const waitTime = delay * Math.pow(2, i);
          console.log(`Waiting ${waitTime}ms before retry...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }
    }

    throw lastError;
  }

  // Batch requests
  async batchRequest(requests) {
    console.log(`Processing ${requests.length} batch requests`);
    
    const promises = requests.map(async (request) => {
      try {
        const result = await this.makeRequest(request.endpoint, request.options);
        return { success: true, data: result, id: request.id };
      } catch (error) {
        return { success: false, error: error.message, id: request.id };
      }
    });

    return Promise.all(promises);
  }
}

// Create singleton instance
export const apiService = new ApiService();
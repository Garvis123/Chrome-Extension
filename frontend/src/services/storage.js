// Storage service for local data management
export class StorageService {
  constructor() {
    this.prefix = 'smart_autofill_';
    this.isExtensionEnv = typeof chrome !== 'undefined' && chrome?.storage?.local;
  }

  // Generic storage methods
  async set(key, value) {
    try {
      const storageKey = this.prefix + key;

      if (this.isExtensionEnv) {
        await chrome.storage.local.set({ [storageKey]: value });
      } else {
        localStorage.setItem(storageKey, JSON.stringify(value));
      }

      return true;
    } catch (error) {
      console.error(`Error setting ${key}:`, error);
      return false;
    }
  }

  async get(key, defaultValue = null) {
    try {
      const storageKey = this.prefix + key;

      if (this.isExtensionEnv) {
        const result = await chrome.storage.local.get([storageKey]);
        return result[storageKey] !== undefined ? result[storageKey] : defaultValue;
      } else {
        const value = localStorage.getItem(storageKey);
        return value ? JSON.parse(value) : defaultValue;
      }
    } catch (error) {
      console.error(`Error getting ${key}:`, error);
      return defaultValue;
    }
  }

  async remove(key) {
    try {
      const storageKey = this.prefix + key;

      if (this.isExtensionEnv) {
        await chrome.storage.local.remove([storageKey]);
      } else {
        localStorage.removeItem(storageKey);
      }

      return true;
    } catch (error) {
      console.error(`Error removing ${key}:`, error);
      return false;
    }
  }

  async clear() {
    try {
      if (this.isExtensionEnv) {
        const allKeys = await chrome.storage.local.get();
        const keysToRemove = Object.keys(allKeys).filter(key =>
          key.startsWith(this.prefix)
        );
        if (keysToRemove.length > 0) {
          await chrome.storage.local.remove(keysToRemove);
        }
      } else {
        Object.keys(localStorage)
          .filter(key => key.startsWith(this.prefix))
          .forEach(key => localStorage.removeItem(key));
      }
      return true;
    } catch (error) {
      console.error('Error clearing storage:', error);
      return false;
    }
  }

  // --- Your existing feature-specific methods ---
  async setUser(userData) { return this.set('user', userData); }
  async getUser() { return this.get('user'); }
  async clearUser() { return this.remove('user'); }

  async setToken(token) { return this.set('auth_token', token); }
  async getToken() { return this.get('auth_token'); }
  async clearToken() { return this.remove('auth_token'); }

  async setPreferences(preferences) { return this.set('preferences', preferences); }
  async getPreferences() {
    const defaults = {
      autoFillEnabled: true,
      aiSuggestionsEnabled: true,
      defaultCountry: 'US',
      showNotifications: true,
      highlightFields: true
    };
    const stored = await this.get('preferences');
    return { ...defaults, ...stored };
  }
  async setPreference(key, value) {
    const prefs = await this.getPreferences();
    prefs[key] = value;
    return this.setPreferences(prefs);
  }

  async setStats(stats) { return this.set('stats', stats); }
  async getStats() {
    const defaults = {
      formsDetected: 0,
      fieldsAutofilled: 0,
      aiSuggestions: 0,
      totalSessions: 0,
      lastUsed: null
    };
    const stored = await this.get('stats');
    return { ...defaults, ...stored };
  }
  async incrementStat(statName, amount = 1) {
    const stats = await this.getStats();
    stats[statName] = (stats[statName] || 0) + amount;
    stats.lastUsed = new Date().toISOString();
    return this.setStats(stats);
  }
  async resetStats() {
    return this.setStats({
      formsDetected: 0,
      fieldsAutofilled: 0,
      aiSuggestions: 0,
      totalSessions: 0,
      lastUsed: null
    });
  }

  async setRecentActivity(activities) { return this.set('recent_activity', activities); }
  async getRecentActivity() { return this.get('recent_activity', []); }
  async addActivity(activity) {
    const activities = await this.getRecentActivity();
    const newActivity = { ...activity, timestamp: Date.now(), id: Date.now().toString() };
    activities.unshift(newActivity);
    if (activities.length > 50) activities.splice(50);
    return this.setRecentActivity(activities);
  }
  async clearRecentActivity() { return this.setRecentActivity([]); }

  async setCachedFormData(url, formData) {
    const cacheKey = `form_cache_${this.hashUrl(url)}`;
    const cacheData = {
      url,
      data: formData,
      timestamp: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000)
    };
    return this.set(cacheKey, cacheData);
  }
  async getCachedFormData(url) {
    const cacheKey = `form_cache_${this.hashUrl(url)}`;
    const cacheData = await this.get(cacheKey);
    if (!cacheData) return null;
    if (Date.now() > cacheData.expiresAt) {
      await this.remove(cacheKey);
      return null;
    }
    return cacheData.data;
  }
  async clearFormCache() {
    if (this.isExtensionEnv) {
      const allKeys = await chrome.storage.local.get();
      const formKeys = Object.keys(allKeys).filter(k => k.startsWith(this.prefix + 'form_cache_'));
      if (formKeys.length) await chrome.storage.local.remove(formKeys);
    } else {
      Object.keys(localStorage)
        .filter(k => k.startsWith(this.prefix + 'form_cache_'))
        .forEach(k => localStorage.removeItem(k));
    }
    return true;
  }

  async setSessionData(sessionData) {
    const session = { ...sessionData, startTime: Date.now(), lastActivity: Date.now() };
    return this.set('current_session', session);
  }
  async getSessionData() { return this.get('current_session'); }
  async updateLastActivity() {
    const session = await this.getSessionData();
    if (session) {
      session.lastActivity = Date.now();
      return this.setSessionData(session);
    }
    return false;
  }
  async clearSessionData() { return this.remove('current_session'); }

  async exportData() {
    if (!this.isExtensionEnv) return null; // export is only relevant for extension storage
    const allKeys = await chrome.storage.local.get();
    const exportData = {};
    Object.keys(allKeys).forEach(key => {
      if (key.startsWith(this.prefix)) exportData[key] = allKeys[key];
    });
    return { version: chrome.runtime.getManifest().version, timestamp: Date.now(), data: exportData };
  }
  async importData(backupData) {
    if (!this.isExtensionEnv) return false;
    if (!backupData?.data) throw new Error('Invalid backup data');
    await this.clear();
    await chrome.storage.local.set(backupData.data);
    return true;
  }

  hashUrl(url) {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      const char = url.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString();
  }

  async cleanupExpiredData() {
    const now = Date.now();
    if (this.isExtensionEnv) {
      const allKeys = await chrome.storage.local.get();
      const expired = Object.keys(allKeys).filter(key =>
        key.startsWith(this.prefix + 'form_cache_') &&
        allKeys[key]?.expiresAt &&
        now > allKeys[key].expiresAt
      );
      if (expired.length) await chrome.storage.local.remove(expired);
    } else {
      Object.keys(localStorage)
        .filter(key => key.startsWith(this.prefix + 'form_cache_'))
        .forEach(key => {
          const data = JSON.parse(localStorage.getItem(key));
          if (data?.expiresAt && now > data.expiresAt) localStorage.removeItem(key);
        });
    }
    return true;
  }

  async getStorageInfo() {
    if (this.isExtensionEnv) {
      const bytesInUse = await chrome.storage.local.getBytesInUse();
      const allKeys = await chrome.storage.local.get();
      const ourKeys = Object.keys(allKeys).filter(k => k.startsWith(this.prefix)).length;
      return { totalBytesUsed: bytesInUse, extensionKeysCount: ourKeys, quota: chrome.storage.local.QUOTA_BYTES || 5242880 };
    } else {
      let totalBytes = 0;
      const ourKeys = Object.keys(localStorage).filter(k => k.startsWith(this.prefix));
      ourKeys.forEach(k => totalBytes += (localStorage.getItem(k)?.length || 0));
      return { totalBytesUsed: totalBytes, extensionKeysCount: ourKeys.length, quota: 5242880 };
    }
  }

  async clearAllData() { return this.clear(); }
}

export const storageService = new StorageService();

import React, { useState, useEffect } from 'react';
import Login from './components/Auth/Login';
import TabLayout from './components/Layout/TabLayout';
import  {storageService} from './services/storage';
import { apiService } from './services/api'; // Use singleton instance

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      setLoading(true);
      
      const cachedUser = await storageService.getUser();
      const cachedToken = await storageService.getToken();

      if (cachedUser && cachedToken) {
        try {
          const response = await apiService.verifyToken(cachedToken);
          if (response.success) {
            setUser(response.data.user);
          } else {
            await storageService.clearUser();
            await storageService.clearToken();
          }
        } catch (error) {
          console.error('Token verification failed:', error);
          await storageService.clearUser();
          await storageService.clearToken();
        }
      }
    } catch (error) {
      console.error('Auth check error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSuccess = async (userData, token) => {
    try {
      await storageService.setUser(userData);
      await storageService.setToken(token);
      
      // Store user data for autofill content script
      await chrome.storage.local.set({ 
        userData: userData,
        authToken: token 
      });
      
      setUser(userData);
    } catch (error) {
      console.error('Error caching user data:', error);
    }
  };

  const handleLogout = async () => {
    try {
      // Clear Chrome identity cache
      const token = await storageService.getToken();
      if (token) {
        chrome.identity.removeCachedAuthToken({ token });
      }
      
      await storageService.clearUser();
      await storageService.clearToken();
      await storageService.clearAllData();
      
      // Clear autofill data
      await chrome.storage.local.remove(['userData', 'authToken']);
      
      setUser(null);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (loading) {
    return (
      <div className="w-96 h-96 flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="w-96 h-96 bg-white">
      {user ? (
        <TabLayout user={user} onLogout={handleLogout} />
      ) : (
        <Login onLoginSuccess={handleLoginSuccess} />
      )}
    </div>
  );
}

export default App;
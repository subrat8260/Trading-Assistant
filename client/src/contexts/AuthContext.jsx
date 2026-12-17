import { useState, useEffect } from 'react';
import AuthContext from './AuthContext.js';
import authService from '../services/authService.js';

const DEFAULT_WORKSPACE_USER = {
  name: 'Trading Workspace',
  email: 'workspace@qsignal.com',
  preferences: {
    theme: 'dark',
    currency: 'USD',
    riskTolerance: 'moderate',
    defaultLeverage: 1,
  },
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(DEFAULT_WORKSPACE_USER);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadWorkspaceUser = async () => {
      try {
        const userRes = await authService.getCurrentUser();
        const userData = userRes?.data?.user;
        if (userData) {
          setUser(userData);
          if (userData?.preferences?.theme) {
            const root = document.documentElement;
            if (userData.preferences.theme === 'dark') {
              root.classList.add('dark');
            } else {
              root.classList.remove('dark');
            }
            localStorage.setItem('theme', userData.preferences.theme);
          }
        }
      } catch (_err) {
        // Fall back to default workspace user even if backend is temporarily unreachable
        setUser(DEFAULT_WORKSPACE_USER);
      } finally {
        setIsLoading(false);
      }
    };

    loadWorkspaceUser();
  }, []);

  const updatePreferences = async (newPreferences) => {
    const response = await authService.updatePreferences(newPreferences);
    if (response?.data?.user) {
      setUser(response.data.user);
      if (newPreferences.theme) {
        const root = document.documentElement;
        if (newPreferences.theme === 'dark') {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
        localStorage.setItem('theme', newPreferences.theme);
      }
    }
    return response;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: true,
        isLoading,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('shopkeeper_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('shopkeeper_token')));

  const logout = useCallback(() => {
    localStorage.removeItem('shopkeeper_token');
    localStorage.removeItem('shopkeeper_user');
    setUser(null);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('shopkeeper_token');
    if (!token) {
      setLoading(false);
      return;
    }

    authService
      .getProfile()
      .then((profile) => {
        setUser(profile);
        localStorage.setItem('shopkeeper_user', JSON.stringify(profile));
      })
      .catch(() => {
        logout();
      })
      .finally(() => {
        setLoading(false);
      });
  }, [logout]);

  const login = async (credentials) => {
    const { token, user: loggedUser } = await authService.login(credentials);
    localStorage.setItem('shopkeeper_token', token);
    localStorage.setItem('shopkeeper_user', JSON.stringify(loggedUser));
    setUser(loggedUser);
    return loggedUser;
  };

  const register = async (payload) => {
    const { token, user: createdUser } = await authService.register(payload);
    localStorage.setItem('shopkeeper_token', token);
    localStorage.setItem('shopkeeper_user', JSON.stringify(createdUser));
    setUser(createdUser);
    return createdUser;
  };

  const isManagerOrAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin,
        isManagerOrAdmin,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

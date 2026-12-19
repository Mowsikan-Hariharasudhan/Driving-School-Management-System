import { createContext, useContext, useState } from 'react';
import { localStore } from '../services/localStore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('dsms_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('dsms_token'));

  const login = async (email, password) => {
    const { token: newToken, user: newUser } = localStore.login(email, password);
    localStorage.setItem('dsms_token', newToken);
    localStorage.setItem('dsms_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    return newUser;
  };

  const logout = () => {
    localStorage.removeItem('dsms_token');
    localStorage.removeItem('dsms_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

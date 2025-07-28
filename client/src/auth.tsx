import React, { createContext, useContext, useState, useEffect } from 'react';

export type User = {
  id: number;
  username: string;
  email: string;
  role: string;
  createdAt: string;
  downloadCount: number;
  maxDownloads: number;
};

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  fetchWithAuth: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem('token');
    if (t) {
      setToken(t);
      fetchProfile(t);
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line
  }, []);

  const fetchProfile = async (t: string) => {
    try {
      const res = await fetch('http://localhost:5000/api/auth/profile', {
        headers: { Authorization: `Bearer ${t}` },
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
      } else {
        setUser(null);
        setToken(null);
        localStorage.removeItem('token');
      }
    } catch {
      setUser(null);
      setToken(null);
      localStorage.removeItem('token');
    }
    setLoading(false);
  };

  const login = async (username: string, password: string) => {
    setLoading(true);
    console.log('Auth: 开始登录请求...'); // 调试信息
    try {
      const res = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      console.log('Auth: 登录响应:', data); // 调试信息
      if (res.ok && data.token) {
        setToken(data.token);
        localStorage.setItem('token', data.token);
        setUser(data.user);
        console.log('Auth: 登录成功'); // 调试信息
      } else {
        console.log('Auth: 登录失败:', data.error); // 调试信息
        throw new Error(data.error || '登录失败');
      }
    } catch (error) {
      console.log('Auth: 登录异常:', error); // 调试信息
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const register = async (username: string, email: string, password: string) => {
    setLoading(true);
    console.log('Auth: 开始注册请求...'); // 调试信息
    try {
      const res = await fetch('http://localhost:5000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });
      const data = await res.json();
      console.log('Auth: 注册响应:', data); // 调试信息
      if (res.ok && data.user) {
        console.log('Auth: 注册成功，开始自动登录...'); // 调试信息
        await login(username, password);
      } else {
        console.log('Auth: 注册失败:', data.error); // 调试信息
        throw new Error(data.error || '注册失败');
      }
    } catch (error) {
      console.log('Auth: 注册异常:', error); // 调试信息
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
  };

  // 全局fetch封装，自动加token
  const fetchWithAuth = (input: RequestInfo, init: RequestInit = {}) => {
    const headers = new Headers(init.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(input, { ...init, headers });
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, fetchWithAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
} 
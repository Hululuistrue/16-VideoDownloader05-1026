import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from './auth';

export default function LoginPage() {
  const { login, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      navigate('/');
    } catch (err: any) {
      if (err.message.includes('用户不存在')) {
        setError('用户不存在，请先注册');
      } else if (err.message.includes('密码错误')) {
        setError('密码错误，请重试');
      } else {
        setError(err.message || '登录失败，请重试');
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-sm animate-fade-in">
        <h2 className="text-2xl font-bold mb-6 text-center text-indigo-700">登录</h2>
        <form onSubmit={handleLogin}>
          <input
            className="w-full mb-3 p-2 border rounded"
            placeholder="用户名"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
          />
          <input
            className="w-full mb-3 p-2 border rounded"
            placeholder="密码"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          {error && <div className="text-red-500 text-sm mb-2 text-center">{error}</div>}
          <button
            className="w-full bg-indigo-600 text-white py-2 rounded font-bold hover:bg-indigo-700 mb-2 disabled:opacity-60"
            type="submit"
            disabled={loading}
          >
            {loading ? '请稍候...' : '登录'}
          </button>
        </form>
        <div className="text-center mt-2">
          <Link to="/register" className="text-indigo-500 hover:underline text-sm">没有账号？注册</Link>
        </div>
      </div>
    </div>
  );
} 
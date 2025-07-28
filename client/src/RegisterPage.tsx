import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from './auth';

export default function RegisterPage() {
  const { register, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await register(username, email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || '注册失败，请重试');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-sm animate-fade-in">
        <h2 className="text-2xl font-bold mb-6 text-center text-indigo-700">注册</h2>
        <form onSubmit={handleRegister}>
          <input
            className="w-full mb-3 p-2 border rounded"
            placeholder="用户名"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
          />
          <input
            className="w-full mb-3 p-2 border rounded"
            placeholder="邮箱"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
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
            {loading ? '请稍候...' : '注册'}
          </button>
        </form>
        <div className="text-center mt-2">
          <Link to="/login" className="text-indigo-500 hover:underline text-sm">已有账号？登录</Link>
        </div>
      </div>
    </div>
  );
} 
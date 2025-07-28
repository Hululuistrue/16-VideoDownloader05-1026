import React from 'react';
import { useAuth } from '../auth';
import { NavLink } from 'react-router-dom';

function HeaderWithAuth() {
  const { user, logout } = useAuth();
  
  return (
    <header className="bg-white/80 backdrop-blur-md shadow-sm sticky top-0 z-50">
      <nav className="container mx-auto px-4 md:px-6 py-3 flex justify-between items-center">
        <h1 className="text-xl font-bold text-indigo-600 flex items-center">
          <svg className="w-7 h-7 mr-2 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" strokeWidth="2" />
            <path d="M8 12l2 2 4-4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          多平台视频下载
        </h1>
        <div className="flex items-center gap-4">
          {user ? (
            <>
              <span className="text-sm text-gray-700">{user.username} ({user.role})</span>
              <button className="text-sm text-red-500 hover:underline" onClick={logout}>登出</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="text-sm text-indigo-600 hover:underline">登录</NavLink>
              <NavLink to="/register" className="text-sm text-indigo-600 hover:underline">注册</NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

export default HeaderWithAuth; 
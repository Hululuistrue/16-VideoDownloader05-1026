import React from 'react';
import './App.css';
import { AuthProvider } from './auth';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';
import MainApp from './components/MainApp';

function App() {
  return (
    <AuthProvider>
      <Router future={{ v7_relativeSplatPath: true }}>
        <div className="App">
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/*" element={<MainApp />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App; 
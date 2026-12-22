import React from 'react';
import ReactDOM from 'react-dom/client';
import axios from 'axios';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/500.css';
import '@fontsource/noto-sans/600.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import '@fontsource/noto-sans-tamil/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import '@fontsource/noto-sans-telugu/400.css';
import '@fontsource/noto-sans-telugu/600.css';
import '@fontsource/noto-sans-telugu/700.css';
import '@fontsource/noto-sans-kannada/400.css';
import '@fontsource/noto-sans-kannada/600.css';
import '@fontsource/noto-sans-kannada/700.css';
import '@fontsource/noto-sans-malayalam/400.css';
import '@fontsource/noto-sans-malayalam/600.css';
import '@fontsource/noto-sans-malayalam/700.css';
import App from './App';
import './index.css';

// Base URL configuration for Vercel deployment (uses VITE_API_URL if defined, otherwise falls back to relative /api)
if (import.meta.env.VITE_API_URL) {
  const cleanUrl = String(import.meta.env.VITE_API_URL).trim().replace(/\/+$/, '');
  axios.defaults.baseURL = cleanUrl.endsWith('/api') ? cleanUrl.slice(0, -4) : cleanUrl;
}

// Helper to resolve active tenant code from URL, localStorage, or JWT payload
function resolveClientCustomerCode(token) {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const urlCode = urlParams.get('tenant') || urlParams.get('code') || urlParams.get('customerCode') || urlParams.get('clientId');
    if (urlCode && urlCode.trim() && urlCode.trim().toLowerCase() !== 'default') {
      return urlCode.trim().toLowerCase();
    }
    const stored = localStorage.getItem('simple_billing_customer_code');
    if (stored && stored.trim() && stored.trim().toLowerCase() !== 'default') {
      return stored.trim().toLowerCase();
    }
    if (token && token.includes('.')) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload?.customerCode && String(payload.customerCode).toLowerCase() !== 'default') {
        return String(payload.customerCode).trim().toLowerCase();
      }
    }
  } catch {}
  return 'default';
}

// Global Axios configuration to ensure Authorization and Tenant headers are always attached
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('simple_billing_token');
    const customerCode = resolveClientCustomerCode(token);
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    config.headers['X-Customer-Code'] = customerCode;
    config.headers['X-Customer-Id'] = customerCode;
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle expired sessions
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('simple_billing_token');
      localStorage.removeItem('simple_billing_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

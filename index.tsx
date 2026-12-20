import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { migrateAccountSettings } from './services/db';
import './index.css';

// Old links used the hash (/#/map): move them to the real address before the router reads it.
if (location.hash.startsWith('#/')) history.replaceState(null, '', import.meta.env.BASE_URL + location.hash.slice(2));
// Settings from the old browser-only accounts become the guest's (services/db.ts).
try { migrateAccountSettings(); } catch { /* storage blocked: nothing to move */ }

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

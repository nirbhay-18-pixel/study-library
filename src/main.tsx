import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App.tsx';

// VitePWA generates the only service worker used by the application.
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.info('A StudyHub update is ready.');
  },
  onOfflineReady() {
    console.info('StudyHub is cached and ready to use offline.');
  },
  onRegisterError(error) {
    console.error('StudyHub service worker registration failed:', error);
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

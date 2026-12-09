import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      // Update silently in the background; new bundle activates on next natural navigation without reloading mid-session
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);

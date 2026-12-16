import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { attemptChunkRecoveryReload, initAppAutoUpdate } from './services/appUpdate';
import { initPWAInstallCapture } from './services/pwaInstallStore';
import { isBenignAdSenseNoDivError } from './services/adPlacement';
import { initClientErrorLogging } from './services/feedback';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    attemptChunkRecoveryReload();
  });

  window.addEventListener(
    'error',
    (event) => {
      const errObj = event.error as { message?: unknown; stack?: unknown } | null | undefined;
      if (
        isBenignAdSenseNoDivError({
          message: event.message || errObj?.message,
          filename: event.filename,
          stack: errObj?.stack,
        })
      ) {
        event.preventDefault();
      }
    },
    true
  );
}

initClientErrorLogging();
initAppAutoUpdate();
initPWAInstallCapture();

if (typeof document !== 'undefined') {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    const strayElements = document.querySelectorAll(
      'body > [data-testid="auth-gate-screen"], body > div:not(#root)'
    );
    strayElements.forEach((el) => {
      if (el !== rootEl && !rootEl.contains(el)) {
        el.remove();
      }
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);

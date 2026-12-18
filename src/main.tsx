import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Global console log filtering to suppress benign background service notifications (e.g. MediaPipe initialization info, Firestore connection retries)
const originalError = console.error;
const originalWarn = console.warn;
const originalLog = console.log;
const originalInfo = console.info;

const shouldSuppress = (msg: any, args: any[]): boolean => {
  const checkStr = (val: any): boolean => {
    if (!val) return false;
    if (typeof val === 'string') {
      const m = val.toLowerCase();
      return m.includes('tensorflow') || 
             m.includes('xnnpack') || 
             m.includes('mediapipe') ||
             (m.includes('firestore') && (m.includes('reach') || m.includes('failed') || m.includes('connection') || m.includes('unavailable'))) ||
             m.includes('unavailable') ||
             m.includes('could not reach cloud firestore backend') ||
             m.includes('connection failed') ||
             m.includes('code=unavailable');
    }
    if (val instanceof Error) {
      return checkStr(val.message) || checkStr(val.stack);
    }
    if (typeof val === 'object') {
      try {
        return checkStr(JSON.stringify(val));
      } catch {
        return false;
      }
    }
    return false;
  };
  
  if (checkStr(msg)) return true;
  for (const arg of args) {
    if (checkStr(arg)) return true;
  }
  return false;
};

console.error = (msg: any, ...args: any[]) => {
  if (shouldSuppress(msg, args)) return;
  originalError(msg, ...args);
};
console.warn = (msg: any, ...args: any[]) => {
  if (shouldSuppress(msg, args)) return;
  originalWarn(msg, ...args);
};
console.log = (msg: any, ...args: any[]) => {
  if (shouldSuppress(msg, args)) return;
  originalLog(msg, ...args);
};
console.info = (msg: any, ...args: any[]) => {
  if (shouldSuppress(msg, args)) return;
  originalInfo(msg, ...args);
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

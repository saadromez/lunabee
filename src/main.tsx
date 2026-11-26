import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'

declare global {
  interface Window {
    ipcRenderer?: any;
    db?: any;
  }
}


if (window.ipcRenderer && (window.ipcRenderer as any).sendSync) {
  window.alert = (msg) => {
    (window.ipcRenderer as any).sendSync('show-alert', msg);
  };
  window.confirm = (msg) => {
    return (window.ipcRenderer as any).sendSync('show-confirm', msg);
  };
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary fallbackTitle="Application Error">
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)


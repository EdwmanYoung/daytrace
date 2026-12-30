import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';

const windowType = new URLSearchParams(window.location.search).get('window');
if (windowType === 'float') document.documentElement.classList.add('float-window');
const view = windowType === 'float' ? import('./FloatingTimer') : windowType === 'break' ? import('./ForcedBreak') : import('./App');
void view.then(({ default: Root }) => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>,
  );
});

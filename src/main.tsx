import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import FloatingTimer from './FloatingTimer';
import ForcedBreak from './ForcedBreak';
import './styles.css';

const windowType = new URLSearchParams(window.location.search).get('window');
if (windowType === 'float') document.documentElement.classList.add('float-window');
const Root = windowType === 'float' ? FloatingTimer : windowType === 'break' ? ForcedBreak : App;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);

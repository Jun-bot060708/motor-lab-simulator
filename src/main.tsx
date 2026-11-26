import React from 'react';
import ReactDOM from 'react-dom/client';
import './bench/styles/bench.css';
import { App } from './app/App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

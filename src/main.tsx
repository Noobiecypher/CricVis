import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './site/theme.css';
import './styles.css';
import App from './App';
import { startSmoothScroll } from './site/smoothScroll';

startSmoothScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './site/theme.css';
import './site/dark.css';
import './styles.css';
import App from './App';
import { startSmoothScroll } from './site/smoothScroll';
import { prefetchStatus } from './api';

prefetchStatus();
startSmoothScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

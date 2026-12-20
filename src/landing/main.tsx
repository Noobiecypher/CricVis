import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../site/theme.css';
import '../site/dark.css';
import './landing.css';
import { Landing } from './Landing';
import { startSmoothScroll } from '../site/smoothScroll';
import { prefetchStatus } from '../api';
import { withLanguage } from '../i18n';

prefetchStatus();
startSmoothScroll();
withLanguage(() => createRoot(document.getElementById('root')!).render(<StrictMode><Landing /></StrictMode>));

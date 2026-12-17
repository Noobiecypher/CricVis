import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../site/theme.css';
import './landing.css';
import { Landing } from './Landing';
import { startSmoothScroll } from '../site/smoothScroll';

startSmoothScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><Landing /></StrictMode>);

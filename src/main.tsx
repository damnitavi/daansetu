import { createRoot } from 'react-dom/client';
import App from './App';
import Diagnostics from './ui/Diagnostics';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root');

const isDiagnostics = window.location.pathname.replace(/\/+$/, '').endsWith('/diagnostics');
createRoot(container).render(isDiagnostics ? <Diagnostics /> : <App />);

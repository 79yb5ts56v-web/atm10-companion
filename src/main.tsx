import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(<HashRouter><App /></HashRouter>);
navigator.storage?.persist?.().catch(() => {});

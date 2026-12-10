import { createRoot, hydrateRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { registerWebMcpTools } from '@/lib/webmcp';
import { LandingBootstrap } from '@/seo/landing-bootstrap';

import './index.css';

registerWebMcpTools();

const root = document.getElementById('root')!;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const homePath = basePath ? `${basePath}/` : '/';
const isPrerenderedHome =
  root.dataset.prerendered === 'landing' &&
  (window.location.pathname === homePath || window.location.pathname === basePath);

if (isPrerenderedHome) {
  hydrateRoot(
    root,
    <ErrorBoundary resetKey={window.location.pathname}>
      <LandingBootstrap App={App} />
    </ErrorBoundary>,
    {
      onCaughtError: (error, errorInfo) => {
        console.error(error, errorInfo.componentStack);
      },
    },
  );
} else {
  createRoot(root, {
    // Keeps caught errors off reportError(), which would raise the dev overlay.
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

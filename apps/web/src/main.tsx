import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { App } from './app';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('HomeMew root element not found');
}

const router=createBrowserRouter([{path:'*',element:<App />}]);

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

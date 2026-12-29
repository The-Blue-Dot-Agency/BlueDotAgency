import React from 'react';
import {hydrateRoot} from 'react-dom/client';
import {captureAttribution} from '../lib/attribution.js';
import StoreApp from './Storefront.jsx';

captureAttribution();

// The store HTML is prerendered by scripts/store/prerender.mjs, so hydrate it instead of re-rendering.
hydrateRoot(
  document.getElementById('root'),
  <React.StrictMode>
    <StoreApp />
  </React.StrictMode>,
);

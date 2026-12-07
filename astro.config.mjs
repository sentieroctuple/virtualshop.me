import { defineConfig } from 'astro/config';
import { contactPreview } from './scripts/contact-preview.mjs';

export default defineConfig({
  site: 'https://virtualshop.me',
  output: 'static',
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  vite: { plugins: [contactPreview] },
});

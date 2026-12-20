import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Link previews (WhatsApp, Slack, X) need absolute URLs. Set SITE_URL when the site is hosted somewhere else.
const siteUrl = (process.env.SITE_URL ?? 'https://noobiecypher.github.io/CricVis').replace(/\/$/, '');

// Two pages: the landing page at / and the planner at /planner/.
// Each is a real HTML file in the build, so static hosting needs no rewrite rules.
export default defineConfig({
  // GitHub Pages serves the site from /CricVis/; everywhere else it is at the root.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), { name: 'site-url', transformIndexHtml: (html: string) => html.replaceAll('__SITE_URL__', siteUrl) }],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(__dirname, 'index.html'),
        planner: resolve(__dirname, 'planner/index.html'),
        privacy: resolve(__dirname, 'privacy/index.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as never);

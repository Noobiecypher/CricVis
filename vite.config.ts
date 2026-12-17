import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Two pages: the landing page at / and the planner at /planner/.
// Each is a real HTML file in the build, so static hosting needs no rewrite rules.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(__dirname, 'index.html'),
        planner: resolve(__dirname, 'planner/index.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as never);

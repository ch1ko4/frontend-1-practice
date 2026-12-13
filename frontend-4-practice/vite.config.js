import { defineConfig } from 'vite';
import mockServer from './server/server.js';

export default defineConfig({
  plugins: [mockServer()],
  server: { host: '127.0.0.1' },
});

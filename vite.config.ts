import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// space.html e friend.html são a mesma aplicação com a prévia de link própria dos convites /s/<código> e /a/<código>.
export default defineConfig({ plugins: [react()], build: { sourcemap: false, rollupOptions: { input: ['index.html', 'space.html', 'friend.html'] } } });

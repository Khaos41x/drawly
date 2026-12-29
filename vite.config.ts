import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// space.html, friend.html, note.html e ajuda.html são a mesma aplicação com a prévia de link própria de /s/<código>, /a/<código>, /v/<código> e /ajuda.
export default defineConfig({ plugins: [react()], build: { sourcemap: false, rollupOptions: { input: ['index.html', 'space.html', 'friend.html', 'note.html', 'ajuda.html'] } } });

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// space.html, friend.html e note.html são a mesma aplicação com a prévia de link própria de /s/<código>, /a/<código> e /v/<código>.
export default defineConfig({ plugins: [react()], build: { sourcemap: false, rollupOptions: { input: ['index.html', 'space.html', 'friend.html', 'note.html'] } } });

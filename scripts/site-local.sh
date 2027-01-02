#!/bin/sh
# Compila o site apontando para o servidor de teste (54331) e serve em 5210, para medir como em produção.
export VITE_COLLABORATION_ENABLED=true VITE_SUPABASE_URL=http://127.0.0.1:54331 VITE_SUPABASE_PUBLISHABLE_KEY=local
node node_modules/vite/bin/vite.js build --mode teste-local --outDir outputs/site-teste --emptyOutDir --logLevel error

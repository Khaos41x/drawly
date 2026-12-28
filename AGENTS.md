# Drawly

React/TypeScript/Vite com pacote oficial Excalidraw e Supabase. Leia PLAN.md e PROGRESS.md.

- Não recriar o editor nem adicionar backend permanente.
- Vinte tabelas de domínio (quadros, Spaces, amizades, estudo e, do 2.0, documentos, versões, Kanbans, comentários, menções, pedidos de IA e repositórios, e do 4.0, páginas públicas); migrations em supabase/migrations são fonte de verdade.
- RLS em toda tabela exposta; nunca colocar segredo/service_role em VITE_* ou Git.
- Mutações de quadro usam RPC com revisão esperada; conflito preserva rascunho.
- Imagens privadas no Storage antes do commit da cena; exportação inclui arquivos.
- Documentar testes realmente executados, distinguindo PostgreSQL local de Supabase remoto.
- Não publicar externamente sem autorização específica. Login humano conforme protocolo.
- Não editar projetos remotos não relacionados; somente dados fictícios em teste.
- Comandos: npm ci; npm run typecheck; npm test; npm run test:db:local; npm run lint; npm run build.
- DER nativo brModelo deve corresponder ao catálogo; não substituir por outro formato.

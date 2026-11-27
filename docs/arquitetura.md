# Arquitetura implementada

SPA React/TypeScript/Vite incorpora o Excalidraw oficial fixado em 0.18.1. Supabase JS conversa diretamente com Auth, Data API/RPC e Storage; não existe backend Node independente. Frontend estático preparado para Cloudflare Pages, ainda sem publicação autorizada.

O banco tem quatro tabelas. auth.users é origem da identidade, perfis guarda apresentação, pastas organiza e quadros guarda cena JSONB/revisão. arquivos_quadro mapeia fileId nativo para hash/metadata; objetos privados ficam em caminho proprietário/quadro/hash. UUID ou hash não substituem autorização. RLS e funções checam a identidade autenticada.

Escritas de quadros passam por RPC com revisão esperada e lock de linha. Upload ocorre antes do registro de arquivo e da gravação da cena; a interface só confirma depois. Banco e Storage não formam uma única transação. Exclusão usa estado técnico excluindo e API Storage antes de remover a linha final. Retentativas permitem concluir exclusão interrompida.

Rascunhos em IndexedDB são separados por usuário/quadro/aba. Autosave agrupa mudanças e mantém uma fila. Conflito não é merge automático: usuário preserva rascunho e pode salvar cópia/exportar. A biblioteca do editor e os elementos gráficos são reutilizados; não existem tabelas por retângulo, texto ou seta.

O armazenamento não oferece E2EE. Administradores do projeto Supabase têm capacidades privilegiadas; o isolamento de usuários é por RLS/Storage. Nunca colocar chaves administrativas no frontend. Não há histórico, equipes ou compartilhamento no MVP.

Decisões: npm/package-lock em vez de instalar Yarn; testes PostgreSQL/PGlite sem Docker; DER gerado/reaberto por classes oficiais do brModelo. Essas adaptações não alteram a stack ou os requisitos acadêmicos aprovados.

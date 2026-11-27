# Instalação e implantação

## Desenvolvimento local

Instalar dependências com npm ci em Node compatível (>=22.12). Criar .env.local a partir de .env.example com URL e chave pública Supabase. Executar npm run dev. Não colocar segredo administrativo em nenhuma variável VITE_*.

## Provisionamento dedicado

1. Usuário prepara sessões autenticadas Supabase e GitHub e confirma que estão prontas.
2. Criar um projeto Supabase Free novo na organização escolhida, sem alterar projetos existentes. Se exigir senha administrativa, usuário a define diretamente no painel.
3. Aplicar arquivos de supabase/migrations em ordem. Não aplicar local-bootstrap.sql remoto.
4. Conferir quatro tabelas com RLS, RPCs/grants e bucket privado quadros-imagens. Executar testes remotos de A/B e Storage antes de considerar segurança validada.
5. Criar OAuth App no GitHub; callback exato é o exibido pelo Supabase para o provedor. Configurar client ID/secret no painel Supabase e somente escopos de identidade necessários.
6. Definir Site URL e allowlist das URLs de desenvolvimento e, depois de autorizada, produção. Usar callback no mesmo origin da aplicação.
7. Extrair catálogo por supabase/tests/catalogo.sql; salvar em docs/modelo/catalogo-remoto.json, regenerar DER/dicionário e comparar hashes/contrato.

## Cloudflare Pages

Só após autorização de publicação: criar projeto Pages dedicado, conectar repositório ou usar upload do build, build npm run build e saída dist. Configurar VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. Domínio gratuito pages.dev; não adquirir domínio/plano pago. Conferir rota SPA, fontes locais, HTTPS e fluxo OAuth.

## Demonstração principal

Entrar com conta de teste, criar quadro, desenhar e inserir imagem, salvar e aguardar Sincronizado. Exportar backup. Encerrar sessão, abrir novo contexto do navegador sem dados anteriores, autenticar e recuperar o quadro e imagem. Registrar resultado como executado somente após concluir esse cenário no serviço real.

## Backup

Exportar cada quadro como .excalidraw inclui imagens. Backup operacional exige dump de banco, migrations e cópia separada dos objetos Storage com manifesto/hashes. Dump não contém bytes Storage. Guardar fora do projeto cloud/Git público e testar restauração em ambiente descartável. Para apagar conta, limpar quadros/objetos, pastas e perfil antes de auth.users; as FKs RESTRICT evitam exclusão de identidade deixando recursos sem proprietário.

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

Entrar com conta de teste, criar quadro, desenhar e inserir imagem, salvar e aguardar “Todas as alterações salvas.”. Exportar backup. Encerrar sessão, abrir novo contexto do navegador sem dados anteriores, autenticar e recuperar o quadro e imagem. Registrar resultado como executado somente após concluir esse cenário no serviço real.

## Backup

Exportar cada quadro como .excalidraw inclui imagens. Backup operacional exige dump de banco, migrations e cópia separada dos objetos Storage com manifesto/hashes. Dump não contém bytes Storage. Guardar fora do projeto cloud/Git público e testar restauração em ambiente descartável. Para apagar conta, limpar quadros/objetos, pastas e perfil antes de auth.users; as FKs RESTRICT evitam exclusão de identidade deixando recursos sem proprietário.

## Ambiente publicado e uso diário — 30/11/2026

- Aplicação: https://excalidraw-cloud-7ya.pages.dev
- Código privado: https://github.com/Khaos41x/excalidraw-cloud
- Supabase: https://supabase.com/dashboard/project/mbhgkjekulzhdyvpgqge
- Organização dedicada Excalidraw Cloud, plano Free, São Paulo; quatro tabelas, RLS e bucket privado `quadros-imagens`.
- OAuth GitHub configurado, homepage no domínio Pages e callback `https://mbhgkjekulzhdyvpgqge.supabase.co/auth/v1/callback`; somente escopo `user:email` no login. Credencial OAuth permanece no provedor gerenciado, fora do Git e frontend.

Entrar com GitHub, criar quadro/pasta, desenhar e aguardar “Todas as alterações salvas.”. O mesmo login recupera os quadros em outros dispositivos. “Exportar” oferece backup nativo com imagens. Estados pendentes ou de falha requerem sincronizar ou exportar antes de limpar o navegador.

A hospedagem foi feita por Direct Upload do `dist` compilado com `.env.local` contendo somente URL e chave pública. Atualizar: `npm ci`, checks pertinentes, `npm run build`, compactar o **conteúdo** de `dist` e enviar como nova implantação de produção ao mesmo projeto Cloudflare Pages. Não enviar `.env.test`, credenciais, fontes ou `work` como assets do site. A cópia local e o processo Vite podem ficar desligados após a implantação.

O catálogo real foi comparado com o acadêmico sem divergência; não foi necessário regenerar ou mudar a estética dos oito documentos/páginas aprovados. Relatórios de testes no diretório outputs distinguem API, Chromium limpo e OAuth pelo navegador integrado. Restauração de backup operacional completo não foi executada.

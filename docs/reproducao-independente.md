# Reprodução independente do Drawly

Este procedimento permite usar uma cópia própria sem depender da máquina ou das contas dos autores. Não fornece acesso ao banco de produção. Requer Git, Node.js 22.12 ou superior compatível, npm e contas próprias no Supabase e GitHub. Cloudflare é necessário apenas para publicação. Não requer Docker ou backend Node permanente.

As configurações abaixo foram conferidas contra o código e as migrations. Não foi criado um segundo projeto remoto durante esta revisão documental; a reprodução integral em infraestrutura nova é um procedimento, não um teste executado nesta revisão.

## 1. Obter o código

```powershell
git clone https://github.com/Khaos41x/drawly.git
cd drawly
npm ci
Copy-Item .env.example .env.local
```

Mantenha package-lock.json e a versão exata do Excalidraw. O postinstall copia assets e o prebuild aplica o patch de texto com guarda de versão. Não substituir a dependência por latest nem remover scripts de preparação. Licenças e atribuições permanecem no projeto.

## 2. Criar um Supabase próprio

No [painel Supabase](https://supabase.com/dashboard), crie um projeto dedicado disponível no plano gratuito. Verifique a cota da conta; não crie organizações para contornar limites. Escolha a região adequada e guarde a senha do banco fora do Git.

No SQL Editor do novo projeto, execute cada migration uma única vez e nesta ordem:

1. supabase/migrations/202611270001_cloud.sql
2. supabase/migrations/202612030001_auth_username.sql
3. supabase/migrations/202612030002_collaboration.sql
4. supabase/migrations/202612030003_catalog_comments.sql

Alternativamente, execute entrega/Banco.sql integralmente **uma única vez em projeto limpo**, pois ele concatena essas mesmas migrations. Não aplique Banco.sql depois de já executar os quatro arquivos. Em projeto existente, aplique somente migrations ainda não aplicadas, após backup. Não recriar auth, storage ou realtime: são schemas gerenciados do Supabase.

Confira as seis tabelas públicas (perfis, pastas, quadros, arquivos_quadro, participantes_quadro, convites_quadro), RLS, funções e bucket privado quadros-imagens. A migration cria o bucket com limite de 10 MiB por arquivo e tipos MIME permitidos. A cena tem limite de 5 MiB; imagens por quadro somam até 50 MiB de hashes distintos.

Em Realtime Settings, mantenha o serviço habilitado e **desabilite Allow public access**. As policies de realtime.messages são criadas pela migration. O aplicativo usa canais privados com épocas de autorização; não criar um canal público como alternativa.

Nunca execute supabase/tests/local-bootstrap.sql no Supabase remoto. Esse arquivo existe somente para testes PostgreSQL locais e cria substitutos de serviços gerenciados.

## 3. Configurar GitHub OAuth

Crie um OAuth App próprio nas [configurações de desenvolvedor do GitHub](https://github.com/settings/developers). Use a URL de desenvolvimento como homepage inicialmente. A Authorization callback URL deve ser o callback exibido pelo provedor GitHub no Supabase do novo projeto, normalmente https://SEU-PROJETO.supabase.co/auth/v1/callback.

No Supabase Auth, habilite GitHub e preencha o Client ID e Client Secret desse OAuth App. O segredo fica somente no painel do provedor gerenciado. Não coloque Client Secret, senha do banco ou service_role nas variáveis VITE_*.

Em Auth URL Configuration, configure Site URL e redirects exatos para http://localhost:5173/ (ou o origin realmente usado no desenvolvimento) e, depois, a URL HTTPS publicada. O frontend retorna ao próprio origin. Evite misturar localhost e 127.0.0.1 sem cadastrar o endereço correspondente.

Mantenha a confirmação de e-mail habilitada. GitHub permite ingresso de usuários novos sem depender de SMTP próprio do Drawly. Cadastro público convencional continua desabilitado até haver envio de confirmação configurado e validado; não desligar a confirmação como atalho.

## 4. Variáveis públicas e execução

Preencha .env.local com os valores do seu projeto:

```dotenv
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUA_CHAVE_PUBLICA
VITE_GOOGLE_AUTH_ENABLED=false
VITE_PUBLIC_SIGNUP_ENABLED=false
VITE_COLLABORATION_ENABLED=true
```

A chave publishable é pública; a segurança depende de Auth, RLS e permissões das funções. Nunca usar chave secret/service_role no frontend. Não reutilizar credenciais ou sessões de teste dos autores.

```powershell
npm run dev
```

Para verificação local do código e do banco descartável:

```powershell
npm run typecheck
npm run lint
npm test
npm run test:db:local
node scripts/test-collaboration-db.mjs
npm run build
```

Os testes DB usam PGlite com substitutos locais de Auth/Storage/Realtime, não validam esses serviços HTTP na nuvem. Scripts de integração remota têm guardas para o projeto de teste original e exigem JWTs fictícios: não executá-los como se fossem testes portáveis do seu projeto sem adaptar conscientemente as guardas e credenciais. Não publicar .env.test, tokens, logs de sessão ou chaves administrativas.

## 5. Publicar frontend estático

Depois de configurar as variáveis, execute npm run build. O resultado é dist; o frontend não depende de npm run dev ou da VM após ser publicado.

No Cloudflare Pages, um projeto Direct Upload pode receber o **conteúdo** de dist por ZIP ou pasta. Outra opção é integrar um repositório e configurar build npm run build e saída dist, com as mesmas variáveis públicas no ambiente de build. Não enviar código-fonte, .env, work ou node_modules como arquivos do site. Direct Upload e integração Git têm fluxos diferentes; um projeto Direct Upload não se converte diretamente em integração Git.

O arquivo public/_redirects já contém a rota da SPA. Confira assets/fontes locais e HTTPS. Atualize Site URL/redirects do Supabase e homepage do OAuth App para o endereço real. Não alterar o callback do GitHub para a URL do frontend: ele continua apontando ao Supabase do novo projeto.

## 6. Validar a cópia própria

Use duas contas próprias de teste e dados fictícios. Verifique entrada GitHub, quadro/pasta, desenho e imagem, autosave e recuperação em contexto limpo. Convide a segunda conta; teste edição simultânea, visualizador sem escrita, isolamento de não convidados, revogação com sessão aberta e reconexão offline. Feche todos os navegadores e recupere novamente a cena durável. Confira erros de console e cotas.

Essas etapas devem ser executadas na cópia independente antes de declará-la validada. Os resultados históricos do projeto original estão em PROGRESS.md; não provam a configuração de um projeto novo.

## 7. Conferir o modelo e preservar dados

entrega/Banco.sql deve equivaler à concatenação ordenada das migrations; entrega/DER.brM3 é editável no brModelo e corresponde às seis entidades/43 atributos mais auth.users externo. O dicionário está em docs/dicionario-dados.md. O anexo entrega/Anexo-SQL.pdf apresenta todo o SQL com destaque de sintaxe.

supabase/tests/catalogo.sql consulta o catálogo no SQL Editor autorizado. Não transforma o catálogo em endpoint administrativo público. Guarde backups de dados, Storage e configurações de Auth separadamente: exportar um quadro não substitui backup completo do serviço. Nunca execute limpeza ou exclusão em banco de outra pessoa.

## Referências oficiais

- [Supabase: GitHub OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
- [Supabase: redirects](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase: autorização Realtime](https://supabase.com/docs/guides/realtime/authorization)
- [Cloudflare Pages: Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

Guias consultados em 04/12/2026. Interfaces e cotas podem mudar; nenhuma assinatura paga é necessária para o procedimento dentro dos limites gratuitos disponíveis na conta.

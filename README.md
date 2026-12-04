# Entrega para avaliação — Drawly

**Centro de Ensino Médio Integrado – CEMI · 1ºA**

- **[Abrir o trabalho em PDF](entrega/Drawly.pdf)**
- **[Baixar pacote completo: DOCX, PDF, DER brModelo, PNG e SQL](https://github.com/Khaos41x/drawly/raw/refs/heads/main/entrega/Drawly-Trabalho-Completo.zip)**
- [Documento editável](entrega/Drawly.docx) · [DER editável no brModelo](entrega/DER.brM3) · [DER em alta resolução](entrega/DER.png)
- [SQL PostgreSQL completo](entrega/Banco.sql) · [Migrations incrementais](supabase/migrations) · [Dicionário de dados](docs/dicionario-dados.md)
- **[Aplicação funcionando](https://drawly-agu.pages.dev)** — acesso pelo GitHub; quadros privados.

O modelo possui seis tabelas de domínio e depende da identidade gerenciada pelo Supabase Auth. O SQL inclui estrutura, constraints, índices, funções e políticas de segurança; requer Supabase/PostgreSQL com Auth, Storage e Realtime. Não executar os stubs locais de testes na nuvem. Evidências e distinção entre testes locais/remotos em [PROGRESS.md](PROGRESS.md); desempenho em [PERFORMANCE.md](PERFORMANCE.md). Credenciais administrativas e dados privados não fazem parte da entrega.

---

# Drawly

Editor oficial Excalidraw com quadros privados, pastas e persistência no Supabase. React, TypeScript e Vite; sem servidor permanente na máquina do usuário.

## Estado da entrega

Aplicação publicada em https://drawly-agu.pages.dev; repositório privado https://github.com/Khaos41x/drawly. Supabase existente atualizado incrementalmente com compartilhamento privado, papéis, cursores e edição simultânea. Produção validada em dois contextos com dados fictícios: 11 cenários colaborativos, 21 regressões do editor e dois ensaios de transição. GitHub OAuth real e login por senha de conta existente aprovados. Google/cadastro público adiados e ocultos, conforme decisão do usuário. Evidências e limites em PROGRESS.md e AUTH_COLLABORATION.md.

Diagnóstico e medições de desempenho: [PERFORMANCE.md](PERFORMANCE.md). O SDK está fixado numa versão oficial exata; `npm ci` aplica somente a pequena reserva de largura de texto verificada para essa versão. Não substituir a dependência por um canal flutuante sem repetir as regressões.

## Executar

Node 22.12 ou superior compatível; npm. O uso de npm e `package-lock.json` evita instalar Yarn na VM e é a alteração de ferramenta registrada no plano.

```powershell
npm ci
Copy-Item .env.example .env.local
# Preencher somente URL e chave publishable do projeto dedicado.
npm run dev
```

Abrir o endereço exibido pelo Vite. O build final é estático; o processo dev só serve ao desenvolvimento e não precisa ficar ligado em produção. Fontes do editor são copiadas automaticamente no postinstall, sem CDN de fontes.

```powershell
npm run typecheck
npm test
npm run test:db:local
npm run lint
npm run build
npm run preview
```

O teste de banco local usa PostgreSQL/PGlite e substitutos SQL mínimos de Auth/Storage, sem Docker. É prova de SQL/integridade/políticas, não de OAuth ou bytes no Supabase. Não aplicar os stubs locais em um projeto remoto.

## Banco e autenticação

Veja `supabase/README.md` e `docs/modelo/contrato-api.md`. Aplicar as migrations versionadas em ordem; as migrations de 03/12 são incrementais sobre o projeto existente. Nunca aplicar os stubs de teste na nuvem. Configurar GitHub OAuth, callback fornecido pelo Supabase e redirects do frontend; segredo OAuth fica no painel Supabase, nunca em VITE_*.

Tabelas: `perfis`, `pastas`, `quadros`, `arquivos_quadro`, `participantes_quadro` e `convites_quadro`. Auth mantém credenciais; cenas ficam em JSONB sem bytes, imagens em bucket privado. RLS impõe isolamento. Escritas via RPC validam proprietário e revisão; não conceder DML direto ao cliente.

## Autenticação e colaboração

GitHub preservado e login por e-mail/senha para contas existentes. Google OAuth e cadastro público ficam ocultos pelas flags `VITE_GOOGLE_AUTH_ENABLED=false` e `VITE_PUBLIC_SIGNUP_ENABLED=false`: não há projeto Google dedicado disponível nem domínio SMTP autorizado. Confirmação de e-mail permanece ativa; não há recuperação de senha.

`VITE_COLLABORATION_ENABLED=true` habilita convites privados de uso único (24 horas), editor/visualizador, participantes online, cursores e edição concorrente com persistência. Somente o proprietário administra acessos. Canais privados mudam de época ao alterar permissões; imagens mantêm Storage privado. Detalhes e limites em AUTH_COLLABORATION.md.

## Documentação acadêmica

Entrega atual: `outputs/documentacao-academica-colaboracao.docx` e `.pdf` (dez páginas), `outputs/der-logico-colaboracao.brM3` e `.png`, e `outputs/modelo-fisico-colaboracao-completo.sql`. Catálogo real: seis tabelas, 43 colunas e dez FKs; dependência auth.users identificada separadamente. Versão anterior de oito páginas preservada para comparação.


- `outputs/documentacao-academica-drawly.docx` e `.pdf`: oito páginas; DOCX editável e PDF com texto selecionável, DER em paisagem.
- `outputs/der-logico-revisado.brM3` e `.png`: DER nativo e exportação em alta resolução.
- `outputs/modelo-fisico-completo.sql`: migration integral executável, incluindo funções, triggers e RLS.
- `outputs/drawly-documentacao-academica.zip`: pacote final com os cinco arquivos acima.
- `docs/modelo/catalogo-remoto.json`: extraído do projeto dedicado real; colunas, constraints, índices e políticas conferidos com o catálogo usado na documentação, sem divergências.

Capa preenchida com instituição CEMI, cinco integrantes e turma 1ºA. Arquivos anteriores preservados localmente para comparação. Fontes de geração em `scripts/generate-academic-revised.py` e `scripts/brmodelo_revised.py`; `scripts/rebrand-academic.py` aplica somente a troca nominal à cópia aprovada. Renderização e validação Drawly descritas em REBRAND.md.

## Limites e recuperação

Compartilhamento privado e colaboração habilitados; sem histórico de versões, equipes ou cobrança. Arquivos até 10 MiB; imagens registradas somam até 50 MiB por quadro, contando hashes distintos. Imagens retiradas da cena permanecem até excluir o quadro, para preservar recuperação/undo. Cenas sem bytes até 5 MiB; importação até 100 MiB.

Somente “Todas as alterações salvas.” confirma nuvem. Rascunhos locais complementam recuperação; apagar dados do navegador antes da sincronização pode apagá-los. Duas abas com revisão diferente geram conflito; salvar cópia preserva o conteúdo. Exportar `.excalidraw` permite guardar backup fora do site.

Supabase Free tem cotas e pausa por inatividade. Não é armazenamento ilimitado nem backup automático garantido. Veja limites e fontes no PLAN.md.

## Implantação

Cloudflare Pages: build `npm run build`, saída `dist`, Node compatível e variáveis públicas do Supabase. Configure redirects OAuth para a URL exata. `public/_redirects` mantém rotas SPA; `public/_headers` aplica cabeçalhos básicos. Publicação autorizada e realizada por Direct Upload do build estático. Não depende de servidor na VM. Atualizações: gerar build com as mesmas variáveis públicas e enviar os conteúdos de `dist` ao projeto Pages dedicado; OAuth usa o domínio de produção exato.

## Licenças

Projeto independente, sem afiliação com Excalidraw/Excalidraw+. Editor MIT; avisos em `THIRD_PARTY_NOTICES.md` e `LICENSE-EXCALIDRAW`. O brModelo oficial é ferramenta externa GPL-3.0, baixada somente para geração do DER; seu JAR não é incorporado ao frontend.

## Usar a aplicação publicada

1. Acessar https://drawly-agu.pages.dev e escolher **Entrar com GitHub**. O primeiro acesso cria o perfil; a autorização pede somente leitura do e-mail.
2. Criar uma pasta, se desejar, e selecionar **Novo quadro**. Desenhar e inserir imagens usando o editor oficial.
3. Aguardar **Todas as alterações salvas.** O salvamento é automático. Se houver erro ou conflito, preservar o rascunho, exportar ou salvar uma cópia antes de limpar os dados locais.
4. Entrar com a mesma conta em outro navegador/dispositivo e abrir o quadro na lista. Exportar gera um `.excalidraw` com as imagens para backup.

Supabase e Cloudflare mantêm a aplicação sem depender da VM. As cotas e a pausa por inatividade do plano gratuito continuam aplicáveis. Backup operacional completo ainda precisa de ensaio de restauração; a exportação nativa com imagens foi testada.

A experiência do editor e o autosave estão documentados em `docs/editor-stability.md`; Ctrl+S/menu são alternativas opcionais e a retentativa aparece quando há falha.

## Identidade Drawly e endereço anterior

URL principal: https://drawly-agu.pages.dev. Repositório privado: https://github.com/Khaos41x/drawly. O endereço anterior continua com a marca Drawly para recuperação de rascunhos ainda locais; não há redirecionamento automático que os torne inacessíveis. Quadros já sincronizados ficam disponíveis ao entrar com a mesma conta no novo endereço. Detalhes e evidências em REBRAND.md.

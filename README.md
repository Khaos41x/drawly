# Entrega para avaliação — Drawly

**Centro de Ensino Médio Integrado – CEMI · 1ºA**

- **[Abrir o trabalho em PDF](entrega/Drawly.pdf)**
- **[Baixar pacote completo: DOCX, PDF, DER brModelo, PNG e SQL](https://github.com/Khaos41x/drawly/raw/refs/heads/main/entrega/Drawly-Trabalho-Completo.zip)**
- [Documento editável](entrega/Drawly.docx) · [DER editável no brModelo](entrega/DER.brM3) · [DER em alta resolução](entrega/DER.png)
- [Anexo SQL integral com destaque de sintaxe](entrega/Anexo-SQL.pdf)
- [Guia de utilização](docs/guia-de-utilizacao.md) · [Guia de reprodução independente](docs/reproducao-independente.md)
- [SQL PostgreSQL completo](entrega/Banco.sql) · [Migrations incrementais](supabase/migrations) · [Dicionário de dados](docs/dicionario-dados.md)
- **[Aplicação funcionando](https://usedrawly.vercel.app)** — acesso pelo GitHub; quadros privados.

O pacote acadêmico em `entrega/` é de 04/12/2026 e descreve seis tabelas; as migrations de 15/12 acrescentam `participantes_pasta` e `convites_pasta`, e a de 16/12 acrescenta `amizades`, `convites_amizade`, `estudos` e `timers_pasta`, e a de 27/12 (Drawly 2.0) acrescenta `documentos`, `versoes_quadro`, `kanbans`, `comentarios`, `mencoes`, `pedidos_ia` e `repositorios_quadro`, e a de 29/12 (Drawly 4.0) acrescenta `paginas_publicas`; todas ainda fora do PDF, do DER e do Banco.sql.

O modelo entregue possui seis tabelas de domínio e depende da identidade gerenciada pelo Supabase Auth. O SQL inclui estrutura, constraints, índices, funções e políticas de segurança; requer Supabase/PostgreSQL com Auth, Storage e Realtime. Não executar os stubs locais de testes na nuvem. Evidências e distinção entre testes locais/remotos em [PROGRESS.md](PROGRESS.md); desempenho em [PERFORMANCE.md](PERFORMANCE.md). Credenciais administrativas e dados privados não fazem parte da entrega.

---

# Drawly

Editor oficial Excalidraw com quadros privados, pastas e persistência no Supabase. React, TypeScript e Vite; sem servidor permanente na máquina do usuário.

## Estado da entrega

Aplicação publicada em https://usedrawly.vercel.app; repositório público https://github.com/Khaos41x/drawly. Supabase existente atualizado incrementalmente com compartilhamento privado, papéis, cursores e edição simultânea. Produção validada em dois contextos com dados fictícios: 11 cenários colaborativos, 21 regressões do editor e dois ensaios de transição. GitHub OAuth real e login por senha de conta existente aprovados. Spaces com link de convite, cadastro público e nova interface publicados em 15/12/2026. Evidências e limites em PROGRESS.md e AUTH_COLLABORATION.md.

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
node scripts/test-folders-db.mjs
npm run lint
npm run build
npm run preview
```

O teste de banco local usa PostgreSQL/PGlite e substitutos SQL mínimos de Auth/Storage, sem Docker. É prova de SQL/integridade/políticas, não de OAuth ou bytes no Supabase. Não aplicar os stubs locais em um projeto remoto.

## Banco e autenticação

Veja `supabase/README.md` e `docs/modelo/contrato-api.md`. Aplicar as migrations versionadas em ordem; as migrations de 03/12 e 15/12 são incrementais sobre o projeto existente. Nunca aplicar os stubs de teste na nuvem. Configurar GitHub OAuth, callback fornecido pelo Supabase e redirects do frontend; segredo OAuth fica no painel Supabase, nunca em VITE_*.

Tabelas: `perfis`, `pastas`, `quadros`, `arquivos_quadro`, `participantes_quadro`, `participantes_pasta`, `convites_quadro`, `convites_pasta`, `amizades`, `convites_amizade`, `estudos` e `timers_pasta`. Auth mantém credenciais; cenas ficam em JSONB sem bytes, imagens em bucket privado. RLS impõe isolamento. Escritas via RPC validam proprietário e revisão; não conceder DML direto ao cliente.

## Autenticação e colaboração

GitHub, e conta com nome, e-mail e senha (`VITE_PUBLIC_SIGNUP_ENABLED=true`). A confirmação de e-mail está desligada no Supabase por decisão do usuário: nenhum e-mail é enviado. O botão do Google aparece com `VITE_GOOGLE_AUTH_ENABLED=true`, depois de configurar o provedor (passo a passo em AUTH_COLLABORATION.md).

Para restaurar uma senha, o administrador executa no SQL Editor do Supabase:

```sql
select public.drawly_redefinir_senha('pessoa@exemplo.com');
```

O comando devolve uma senha temporária e encerra as sessões da conta. A pessoa entra com ela e troca em **Menu da conta → Alterar senha**.

Num Space, todos veem, criam e editam os quadros ao vivo. O dono copia o link `/s/<código>` e quem abrir entra com a própria conta.

`VITE_COLLABORATION_ENABLED=true` habilita convites privados de uso único (24 horas), editor/visualizador, participantes online, cursores e edição concorrente com persistência. Somente o proprietário administra acessos. Canais privados mudam de época ao alterar permissões; imagens mantêm Storage privado. Detalhes e limites em AUTH_COLLABORATION.md.

## Documentação acadêmica

Arquivos atuais na pasta [entrega](entrega): [Drawly.pdf](entrega/Drawly.pdf), [Drawly.docx](entrega/Drawly.docx), [DER.brM3](entrega/DER.brM3), [DER.png](entrega/DER.png), [Banco.sql](entrega/Banco.sql) e [Anexo-SQL.pdf](entrega/Anexo-SQL.pdf). O [ZIP completo](entrega/Drawly-Trabalho-Completo.zip) contém esses seis arquivos e os dois guias.

Revisão de 04/12/2026: capa Dezembro 2026, links clicáveis, tabelas nativas com grade/células coerentes e identificadores legíveis; dez páginas na exportação Word. DER em paisagem, seis entidades/43 atributos mais auth.users; nativo reaberto no brModelo. O anexo apresenta as quatro migrations integrais com destaque de sintaxe em 18 páginas, vinculado no capítulo Modelo Físico; Banco.sql é a fonte executável.

As versões anteriores em outputs são registros históricos, não a entrega atual. A validação visual no Google Docs compartilhado ainda depende da abertura e identificação desse documento pelo usuário; não confundir o PDF local revisado com essa etapa pendente.

## Limites e recuperação

Compartilhamento privado e colaboração habilitados, com histórico de versões, Spaces e link público só para leitura; sem cobrança. Arquivos até 10 MiB; imagens registradas somam até 50 MiB por quadro, contando hashes distintos. Imagens retiradas da cena permanecem até excluir o quadro, para preservar recuperação/undo. Cenas sem bytes até 5 MiB; importação até 100 MiB.

Somente “Todas as alterações salvas.” confirma nuvem. Rascunhos locais complementam recuperação; apagar dados do navegador antes da sincronização pode apagá-los. Duas abas com revisão diferente geram conflito; salvar cópia preserva o conteúdo. Exportar `.excalidraw` permite guardar backup fora do site.

Supabase Free tem cotas e pausa por inatividade. Não é armazenamento ilimitado nem backup automático garantido. Veja limites e fontes no PLAN.md.

## Implantação

Vercel, ligada ao repositório: cada push na `main` publica. Build e cabeçalhos em `vercel.json`; variáveis públicas em `.env.vercel`. O endereço anterior usa Cloudflare Pages: build `npm run build`, saída `dist`, Node compatível e variáveis públicas do Supabase. Configure redirects OAuth para a URL exata. `public/_redirects` mantém rotas SPA; `public/_headers` aplica cabeçalhos básicos. Publicação autorizada e realizada por Direct Upload do build estático. Não depende de servidor na VM. Atualizações: gerar build com as mesmas variáveis públicas e enviar os conteúdos de `dist` ao projeto Pages dedicado; OAuth usa o domínio de produção exato.

## Licenças

Projeto independente, sem afiliação com Excalidraw/Excalidraw+. Editor MIT; avisos em `THIRD_PARTY_NOTICES.md` e `LICENSE-EXCALIDRAW`. O brModelo oficial é ferramenta externa GPL-3.0, baixada somente para geração do DER; seu JAR não é incorporado ao frontend.

## Usar a aplicação publicada

1. Acessar https://usedrawly.vercel.app e criar uma conta com e-mail e senha ou escolher **Continuar com GitHub**. O primeiro acesso cria o perfil.
2. Criar uma pasta, se desejar, e selecionar **Novo quadro**. Desenhar e inserir imagens usando o editor oficial.
3. Aguardar **Todas as alterações salvas.** O salvamento é automático. Se houver erro ou conflito, preservar o rascunho, exportar ou salvar uma cópia antes de limpar os dados locais.
4. Entrar com a mesma conta em outro navegador/dispositivo e abrir o quadro na lista. Exportar gera um `.excalidraw` com as imagens para backup.

Supabase e Cloudflare mantêm a aplicação sem depender da VM. As cotas e a pausa por inatividade do plano gratuito continuam aplicáveis. Backup operacional completo ainda precisa de ensaio de restauração; a exportação nativa com imagens foi testada.

A experiência do editor e o autosave estão documentados em `docs/editor-stability.md`; Ctrl+S/menu são alternativas opcionais e a retentativa aparece quando há falha.

## Identidade Drawly e endereço anterior

URL principal: https://usedrawly.vercel.app. Repositório: https://github.com/Khaos41x/drawly. Os endereços anteriores, como https://drawly-agu.pages.dev, continuam no ar para recuperação de rascunhos ainda locais; não há redirecionamento automático que os torne inacessíveis. Eles entregam o site da Vercel por `endereco-antigo/_worker.js`, então acompanham cada publicação sem novo envio. Quadros já sincronizados ficam disponíveis ao entrar com a mesma conta no novo endereço. Detalhes e evidências em REBRAND.md.

# Progresso da implementação

Atualizado em 27/11/2026. Plano aprovado pelo usuário; implementação local concluída nesta etapa. **MVP ainda não validado de ponta a ponta: faltam projeto Supabase/OAuth e demonstração real em contexto limpo.**

## Concluído e verificado localmente

- Repositório Git em main, estrutura React/TypeScript/Vite e dependências npm, sem Docker ou instalação administrativa.
- Excalidraw oficial 0.18.1, CSS/fontes locais e avisos MIT/fontes preservados.
- Migration com quatro tabelas, constraints, índices, FK composta pasta/proprietário, triggers, RPCs CAS, grants, RLS e bucket privado.
- Frontend real: OAuth GitHub preparado, quadros/pastas CRUD, editor, temas, save manual/auto, upload privado SHA-256 e download com integridade, import/export completo.
- Cache IndexedDB por usuário/quadro/aba, retry, conflitos e salvar cópia. Corrigidas perdas potenciais de edição durante cópia e exportação indisponível quando cloud falha; exclusão interrompe em falta de progresso.
- DER .brM3 gerado e reaberto no brModelo oficial 3.3.2, inclusive desktop. Quatro tabelas de domínio + auth.users externa, 27 colunas representadas e 5 FKs. PNG 4560×3560.
- Documentação acadêmica gerada do catálogo PostgreSQL local aplicado: minimundo, requisitos/regras, DER, dicionário e SQL completo. DOCX/PDF de 15 páginas, revisados visualmente; capa com campos explícitos pendentes.
- Scripts de geração e checagem de consistência; README/AGENTS, arquitetura, instalação/implantação e backup documentados.

## Testes efetivamente executados

| Verificação | Resultado | Limite |
|---|---|---|
| npm run test:db:local | 18 grupos aprovados | PostgreSQL/PGlite com substitutos SQL Auth/Storage; não prova cloud/bytes |
| npm test | 8 testes aprovados | Bytes/hash, entradas inválidas e limites imagem/JSON |
| typecheck, lint, format:check | Passaram | Aplicação src |
| npm run build | Passou | Build estático; aviso de chunks grandes do editor/diagramas |
| Playwright Chromium | Passou; zero pageerrors | Login sem configuração, temas desktop/móvel, round-trip adapter com imagem, montagem real do editor isolado |
| brModelo round-trip | Passou | Nomes/tipos/NULL/PK/UNIQUE/FK e referências comparados ao catálogo local; abertura desktop registrada |
| npm run check:model | Passou | Hash catálogo/docs/DER, migrations, SQL normalizado, dicionário e RLS |
| npm run test:cloud:check | Passou sem rede | Pré-validação do script; não é teste remoto |
| npm audit produção | 0 crítico/alto/moderado; 4 baixos | Alertas baixos transitivos editor/Mermaid/KaTeX permanecem |
| DOCX/PDF | Exportado no Word; páginas inspecionadas | render_docx.py falhou por ausência de LibreOffice; usado Word instalado |

Uma execução inicial de npm test coletou o clone upstream e falhou em suites que dependem do monorepo original. Corrigido o escopo Vitest para src/**/*.test.ts; execução final de 8 testes passou. O comparador SQL foi ajustado para normalizar CRLF Windows/Unix, sem diferenças de conteúdo.

Overrides específicos de nanoid e lodash-es eliminaram alertas altos da primeira auditoria; editor revalidado após ajuste. Não houve downgrade do Excalidraw.

## Não executado e não declarado concluído

- Projeto/migrations Supabase remoto, catálogo remoto, OAuth GitHub real.
- Data API/Storage reais com duas contas fictícias.
- Demonstração completa: salvar desenho+imagem, logout, contexto limpo, login e recuperação.
- Backup/restauração operacional real do banco e Storage.
- Publicação Cloudflare e repositório GitHub remoto.

## Pendências humanas e próximas ações

1. Confirmar sessões prontas em https://supabase.com/dashboard (organização para projeto novo Free) e https://github.com/settings/developers (OAuth App). Solicitação enviada; nenhuma sessão autenticada usada sem confirmação.
2. Se Supabase exigir senha administrativa, usuário a define no painel sem enviar no chat.
3. Informar instituição, turma e nomes dos integrantes para a capa; pergunta enviada, sem resposta até este registro.
4. Publicação externa exige autorização específica posterior.

Após confirmação: criar projeto dedicado, configurar OAuth, aplicar migrations, executar testes remotos e cenário principal; extrair catálogo remoto, regenerar DER/dicionário/documento e registrar resultados. Cloudflare preparado/documentado, sem publicação não autorizada.

# Autenticação e colaboração

## Operação

GitHub existente e login e-mail/senha utilizam Supabase Auth. UUIDs e contas existentes preservados. Username opcional único nos perfis; cadastro preparado, mas oculto em produção. Google OAuth adiado por cota de projetos; SMTP adiado porque não há domínio autorizado. Confirmação de e-mail continua habilitada. Nenhuma fusão customizada de contas ou recuperação de senha.

Abra um quadro, escolha Compartilhar, selecione Editor ou Visualizador e gere o convite. Envie o link por um canal privado. A pessoa precisa autenticar-se e aceitar explicitamente. Convite de uso único, válido por 24 horas, revogável. Somente o proprietário administra participantes e permissões. Máximo de nove convidados por quadro; proprietário incluído totaliza dez participantes.

## Integridade e segurança

Migrations incrementais de 03/12 preservam tabelas e funções anteriores. participantes_quadro e convites_quadro são as duas entidades adicionais, com RLS. Apenas hash do token aleatório de 256 bits é persistido. Token fica no fragmento do convite, removido da URL depois da leitura, e não no catálogo/documentação.

Canais Realtime privados identificam quadro e época UUID. Mudanças de acesso rotacionam a época. Um receptor com autorização antiga pode conservar o canal antigo em cache, mas nenhum dado novo é enviado ali. Há revalidação periódica e por eventos de controle, desconexão e bloqueio do editor após revogação. Broadcast transitório usa HTTP com autorização reavaliada em cada envio; não depende exclusivamente do cache de autorização WebSocket. Realtime não é armazenamento durável.

Merge persistente serializado por lock da linha; elementos por ID/versão/nonce, incluindo tombstones de exclusão. Cliente utiliza reconciliador oficial público da versão fixada do Excalidraw. Conflitos entre edições do mesmo elemento convergem deterministicamente; não há garantia de preservar dois textos divergentes como versões alternativas. Histórico local segue o mecanismo do editor; não é histórico compartilhado de versões.

Storage privado permite leitura a participantes e escrita a editores; imagens são registradas e enviadas antes do commit da cena. Arquivos conhecidos não são reenviados. Elementos de imagem só entram no fluxo transitório após a persistência dos bytes; recuperação durável adiciona arquivos antes de reconciliar a cena.

Quadros pessoais mantêm CAS e caminho otimizado sem canais/polling de colaboração. Ativar compartilhamento exige sincronização prévia e pausa breve somente da persistência durante a transição; o canvas continua editável. Cliente antigo não pode sobrescrever quadro convertido: RPC pessoal rejeita explicitamente.

## Desempenho e limites

Alterações transmitidas em lotes, somente elementos modificados; cursores não são gravados no PostgreSQL. Intervalo adaptado ao número online (200 ms com duas pessoas). Lotes limitados a cem elementos/180 KB; elementos maiores seguem pelo salvamento durável. Polling de permissões a cada dez segundos apenas em quadros compartilhados. Cotas Free observadas: 200 conexões, 100 mensagens/s, 20 eventos Presence/s e 256 KB por Broadcast; outros quadros e clientes compartilham a mesma cota. Não há promessa de escala ilimitada.

Revisão durável pode transportar a cena para recuperação, sem transmissão contínua da cena inteira por movimento. Indicadores de persistência não remontam o editor. Fonte/renderização/caret e filtros none permanecem preservados. Métricas direcionadas em PERFORMANCE.md.

## Evidências

scripts/test-collaboration-db.mjs: dez casos PostgreSQL/PGlite com stubs locais, sem alegação de nuvem. scripts/test-collaboration-cloud.mjs: autorização real Supabase, Storage e Realtime, inclusive sessão revogada ativa. scripts/test-collaboration-browser.mjs: dez cenários reais em dois contextos independentes com duas contas fictícias. scripts/test-editor-experience.mjs: regressão de digitação/autosave/imagens e recuperação pessoal. Relatórios em outputs/auth-collaboration e outputs/editor-stability-*.

Credenciais fictícias e administrativas de teste ficam fora do Git, protegidas localmente. Não executar os stubs SQL locais no Supabase. Falhas de rede preservam rascunhos; o recebimento remoto só é anunciado como durável após confirmação do PostgreSQL. Testes Chromium/Chrome não equivalem à certificação de todos os navegadores ou à VM SERPRO.


## Publicação e rollback

Código funcional: fea9693. Pages principal f6394cdf-123b-41c4-abe1-a7c99b38f1a8; compatibilidade do endereço anterior f166ec64-ae4c-47bd-a0dc-ba25ebb3a9bb, mesmo build. HTTPS e hashes HTML/JS/CSS verificados no principal; HTML igual no legado. GitHub OAuth real retornou ao dashboard em produção sem abrir/alterar quadros reais.

Baseline anterior 8fd5ffb / Pages a8e2c2b9 preservada. Não remover migrations ou participantes para voltar frontend: cliente anterior continua funcional em quadros pessoais, mas sua RPC antiga rejeita alterações em compartilhados para impedir perda de dados. Nesse rollback, quadros compartilhados exigem restaurar o frontend novo para editar; dados duráveis permanecem intactos.

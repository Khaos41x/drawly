# Requisitos e regras de negócio

## Requisitos funcionais

| Código | Requisito | Critério de aceitação |
|---|---|---|
| RF01 | Cadastro inicial, login e logout com GitHub OAuth | Primeiro acesso cria identidade/perfil; sessão pode ser encerrada |
| RF02 | Gerenciar múltiplos quadros | Criar, listar, abrir, renomear e excluir com confirmação |
| RF03 | Organizar em pastas de um nível | Criar, renomear, mover quadro e remover pasta preservando seus quadros |
| RF04 | Editar no Excalidraw oficial | Ferramentas e temas do componente permanecem disponíveis |
| RF05 | Salvar manualmente | Revisão é confirmada na nuvem antes do estado sincronizado |
| RF06 | Salvar automaticamente | Edições são agrupadas por debounce, sem request por movimento |
| RF07 | Recuperar pendências | Rascunho sobrevive a recarregamento local; falha não o apaga |
| RF08 | Importar e exportar formato nativo | Cenas com imagens completam round-trip .excalidraw |
| RF09 | Preservar imagens privadas | Desenho e imagens retornam em contexto limpo autenticado |
| RF10 | Mostrar estado do salvamento | Pendente, salvando, sincronizado, falha e conflito distinguíveis |
| RF11 | Impedir acesso cruzado | Usuário B e anônimo não acessam dados privados de A |
| RF12 | Evitar sobrescrita desatualizada | Gravação com revisão antiga falha e preserva conteúdo local |

## Requisitos não funcionais

- RNF01 — Frontend estático e serviços gerenciados, sem servidor permanente na VM.
- RNF02 — Uso dos planos gratuitos dentro das cotas documentadas, sem promessa de armazenamento ilimitado.
- RNF03 — Integridade referencial, restrições de domínio e autorização impostas no banco/Storage.
- RNF04 — Credenciais privilegiadas ausentes do frontend e do Git.
- RNF05 — Documentação, DER brModelo, dicionário e SQL consistentes com o catálogo aplicado.
- RNF06 — Interface em português, temas, teclado, feedback de erro e responsividade.
- RNF07 — Build e testes reproduzíveis com evidências que distinguem ambiente local e remoto.

## Regras de negócio

1. RN01 — A identidade vem de auth.users.id; perfis não armazena senha.
2. RN02 — Cada pasta e quadro tem um único proprietário, que não pode ser transferido.
3. RN03 — Pastas não têm subpastas; nome após trim tem de 1 a 100 caracteres e é único por proprietário, sem distinção entre maiúsculas/minúsculas.
4. RN04 — Título do quadro tem de 1 a 200 caracteres após trim; títulos repetidos são permitidos.
5. RN05 — A pasta de um quadro, se houver, pertence ao mesmo proprietário ou foi compartilhada com ele; um trigger impede outro vínculo.
6. RN06 — Mutações de quadros existentes exigem revisão esperada; o banco incrementa revisão e data de atualização.
7. RN07 — A cena só é confirmada após verificar os arquivos referenciados.
8. RN08 — Arquivos são privados e imutáveis; o mesmo hash reutiliza objeto dentro do quadro, preservando fileIds nativos distintos.
9. RN09 — Falhas deixam o conteúdo pendente e permitem nova tentativa ou exportação; cache local não substitui a nuvem.
10. RN10 — Excluir pasta move seus quadros à raiz; excluir quadro requer confirmação e limpeza retomável dos arquivos.
11. RN11 — Anônimo não acessa dados de domínio; autenticado só acessa os próprios recursos e os que foram compartilhados com ele.
12. RN12 — Exportação portátil contém todos os binários necessários ao desenho.
13. RN13 — Histórico de versões não integra o produto; a colaboração ocorre por pasta compartilhada ou convite de quadro.
14. RN14 — Retry não cria quadro duplicado nem sobrescreve silenciosamente uma revisão concorrente.

As migrations e o contrato SQL detalham a implementação física. Limites de tamanho e MIME efetivos devem ser consultados no catálogo/dicionário gerados e na configuração do bucket.

# Banco Drawly

As sete migrations versionadas, em ordem, são a fonte do modelo físico. Aplicar uma vez,
em projeto Supabase novo e dedicado; não recria os schemas gerenciados auth/storage.
As doze tabelas públicas possuem RLS e somente SELECT direto para authenticated (nenhum acesso direto em `convites_pasta`, `amizades`, `convites_amizade`, `estudos` e `timers_pasta`).
Escritas passam por funções pequenas com verificação explícita de auth.uid(),
search_path vazio e EXECUTE restrito. O frontend não utiliza credencial privilegiada.

O contrato de funções e arquivos está em `docs/modelo/contrato-api.md`.
`tests/catalogo.sql` extrai a estrutura aplicada em ambiente remoto, sem RPC pública
administrativa. A extração deve ser feita somente pelo administrador autorizado.

## Validação local sem Docker

Execute `node scripts/test-db-local.mjs`. A execução cria um PostgreSQL PGlite
descartável, aplica a migration completa, testa constraints/RLS/RPCs/CAS e exporta
o catálogo real em `docs/modelo/catalogo-local.json`. O relatório fica em
`outputs/testes-banco-local.json`.

`tests/local-bootstrap.sql` cria substitutos mínimos para os contratos SQL de
auth.uid(), auth.users, storage.buckets e storage.objects. **Não aplicar esse
bootstrap em Supabase.** Esses testes não demonstram OAuth HTTP, bytes Storage,
cotas do provedor, emails, configuração de bucket no serviço ou redirects reais.

## Exclusão e retenção

Exclusão de pasta move quadros para raiz e incrementa revisões na mesma transação.
Exclusão de quadro tem duas fases: marcar excluindo, remover todos os objetos pelo
Storage API e finalizar o registro. Caso interrompida, retomar a mesma operação.
Arquivos de quadros ativos são imutáveis; os que saem da cena permanecem até
exclusão do quadro. Objetos enviados sem commit também podem permanecer, devendo
ser reconciliados pelo administrador sem apagar uploads em andamento.

Excluir identidade Auth é operação administrativa fora do MVP: remover objetos e
quadros, pastas e perfil antes da identidade. FKs RESTRICT impedem cascata
silenciosa de identidade que deixaria binários órfãos.


Procedimento atualizado: [reprodução independente](../docs/reproducao-independente.md). O SQL integral está em entrega/Banco.sql e o anexo com destaque de sintaxe em entrega/Anexo-SQL.pdf.

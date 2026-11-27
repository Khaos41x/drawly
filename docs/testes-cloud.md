# Testes reais no Supabase dedicado

O script `scripts/test-cloud.mjs` utiliza **Auth getUser, Data API/RPC e Storage
reais**. Não usa service_role, não cria identidades e não simula respostas.
O teste só pode ser executado depois de preparar as sessões e autorizar o uso do
projeto novo dedicado. Não foi executado remotamente nesta entrega inicial.

## Preparação

1. Aplicar as migrations no projeto gratuito dedicado.
2. Cadastrar duas contas fictícias de teste pelo Auth. Confirmar login válido e
   obter temporariamente seus access tokens em ambiente seguro. O script valida
   ambos com `auth.getUser` e rejeita identidades iguais. Não enviar os tokens no
   chat, não colocá-los em VITE_* nem usar contas/dados institucionais.
3. Criar `.env.test` local (ignorado pelo Git), com permissões de acesso adequadas:

```dotenv
VITE_SUPABASE_URL=https://REFERENCIA.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=CHAVE_PUBLICA_DO_PROJETO
CLOUD_TEST_PROJECT_REF=REFERENCIA
CLOUD_TEST_JWT_A=ACCESS_TOKEN_CONTA_FICTICIA_A
CLOUD_TEST_JWT_B=ACCESS_TOKEN_CONTA_FICTICIA_B
CLOUD_TEST_ALLOW_REMOTE=dedicated-test-project
```

O arquivo é necessário apenas ao comando de teste; não deve ser incorporado ao
build. Tokens expiram: se a validação de sessão falhar, renovar pelo fluxo Auth
autorizado. A chave pública pode ser publishable ou anon legada, mas **não**
secret/service_role. A URL deve corresponder à referência explícita do projeto.

## Execução e limites da prova

```powershell
node scripts/test-cloud.mjs --dry-run
node --env-file=.env.test scripts/test-cloud.mjs
```

`--dry-run` não acessa rede e não conta como teste de nuvem aprovado. Sem todas as
variáveis e o reconhecimento explícito do projeto dedicado, o script termina
antes de qualquer chamada. Nenhuma credencial é impressa ou escrita no relatório.

O script cria somente pastas/quadros com UUIDs próprios desta execução e um PNG
fictício de um pixel. Testa RLS A/B/anônimo; DML direto; funções cruzadas;
integridade pasta/proprietário; upload privado; conferência de tamanho/MIME;
leitura proibida; CAS; repetição imediata; recuperação de cena e bytes em outro
cliente sem cache; negação de overwrite/delete ativo; remoção de pasta; e limpeza
dos objetos/quadros/pastas criados. Não altera recursos que já existiam.

O relatório real, com grupos aprovados/falhos e estado da limpeza, será gravado em
`outputs/testes-cloud.json`. Se houver interrupção/erro, pode restar um quadro
fictício em estado excluindo; concluir sua exclusão pela aplicação. O script não
apaga usuários Auth. Não transformar um relatório inexistente em prova de sucesso.

Um cliente Supabase novo sem cache prova a independência da persistência de dados
locais na camada API. Ainda é necessário o ensaio pelo navegador: cadastro OAuth,
desenho com imagem, save, logout, contexto limpo, novo login e recuperação visual.
O teste API não substitui esse cenário, testes de layout ou restauração de backup.

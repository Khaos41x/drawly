# DER lógico no brModelo

Foi utilizado o **brModelo desktop oficial 3.3.2**, obtido de https://brmodelo.com/brModelo.jar, sem instalação ou privilégios administrativos. O arquivo `.brM3` foi produzido por suas classes reais de modelo lógico (`DiagramaLogico`, `Tabela`, `Campo`, `Constraint`, `LogicoLinha`) e pelo seu serializador `GuardaPadraoBrM`; o formato binário não foi reimplementado.

O gerador usa o catálogo PostgreSQL aplicado em `docs/modelo/catalogo-local.json`. O ambiente atual é PostgreSQL/PGlite com substitutos de Auth/Storage para teste, **não Supabase remoto**. As quatro tabelas de domínio e suas colunas, tipos exatos, NOT NULL, PKs, UNIQUEs, FKs simples/composta e CHECKs são extraídas desse catálogo. `auth.users` é representada como dependência externa, somente com sua PK utilizada.

Validações executadas:

- Serialização e reabertura pelo próprio `Diagrama.LoadFromFile` do JAR oficial.
- Contagem após round-trip: 5 tabelas representadas (4 de domínio + auth.users), 27 colunas e 5 FKs.
- PNG de alta resolução renderizado pelo método `ExternalPaint` do próprio brModelo; inspeção visual realizada.
- Abertura real pela interface desktop do brModelo: aba `der-logico`, arquivo `der-logico.brM3`, inspetor `Diagrama: Lógico`; tabelas e cardinalidades visíveis. Evidência `outputs/der-brmodelo-aberto.png`.
- Relação Auth/perfil marcada 1 para 0..1, pois a FK também é PK. A existência de exatamente um perfil para usuários da aplicação é assegurada pelo provisionamento, e não pela FK isolada.

Arquivos de entrega:

- `outputs/der-logico.brM3`: documento nativo editável.
- `outputs/der-logico.png`: exportação de alta resolução pelo renderizador oficial.
- `outputs/der-logico-verificacao.txt`: hashes e verificação de round-trip.
- `outputs/der-brmodelo-aberto.png`: evidência da abertura no aplicativo oficial.

Para reproduzir (Java JDK 21 ou compatível no PATH, Python 3):

```powershell
python scripts/brmodelo_generate.py --catalog docs/modelo/catalogo-local.json --output outputs/der-logico
```

O script baixa o JAR oficial apenas se ele não estiver em `work/brModelo.jar`; compila o adaptador em `scripts/BrModeloGenerate.java`, usa as APIs oficiais e reabre o arquivo gerado antes de exportar PNG. Os hashes do catálogo e JAR são registrados. O formato `.brM3` usa serialização Java: abra somente arquivos de origem confiável.

O brModelo suporta PK/FK/UNIQUE nativamente, mas não representa toda a semântica de CHECK PostgreSQL em sua estrutura de constraints. Por isso os CHECKs completos aparecem como **notas editáveis** extraídas do catálogo, além da documentação do dicionário/SQL. Defaults, índices e RLS permanecem no dicionário e SQL; o gerador SQL automático do brModelo não substitui a migration PostgreSQL versionada.

A exportação entregue é PNG de alta resolução, não SVG. Isso evita apresentar uma imagem raster encapsulada como se fosse vetor real.

Antes da entrega final conectada, repetir a geração com o catálogo extraído do projeto Supabase dedicado efetivamente aplicado. A validação local não deve ser descrita como teste de Auth ou Storage remoto.

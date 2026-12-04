# Apresentação

O Excalidraw permite criar desenhos, diagramas e anotações visuais. Na aplicação gratuita, parte importante da persistência depende dos dados do navegador. A limpeza desses dados ou o uso de outra máquina pode impedir recuperar um desenho que não tenha sido exportado. O problema é frequente em ambientes com máquinas virtuais ou dispositivos diferentes.

O Drawly incorpora o editor oficial e acrescenta autenticação, organização e persistência privada na nuvem. A pessoa entra com sua conta GitHub, mantém vários quadros e os organiza em pastas opcionais. Após um salvamento confirmado, pode voltar a abrir o conteúdo em outro navegador autenticado, incluindo suas imagens.

O minimundo compreende usuários autenticados, perfis, pastas, quadros e arquivos dos quadros. A identidade é mantida pelo Supabase Auth; o perfil contém apenas dados de apresentação. Cada pasta e cada quadro pertencem a um único perfil. Uma pasta pode não conter quadros ou conter vários. Um quadro pode ficar sem pasta, na raiz, ou pertencer a uma única pasta de seu proprietário. Um quadro possui uma cena gráfica e pode usar vários arquivos de imagem; cada registro de arquivo pertence a um único quadro.

As formas, textos e setas permanecem no formato flexível do Excalidraw, em JSONB. O banco relacional representa identidade, propriedade, organização, revisões e metadados dos arquivos. As imagens são mantidas em um bucket privado do Supabase Storage. Essa divisão preserva o editor original e permite demonstrar integridade referencial e controle de acesso no banco.

O MVP mantém uma cena corrente por quadro. Não contempla histórico de versões, compartilhamento ou colaboração simultânea. Duas abas podem editar, mas uma revisão antiga não substitui silenciosamente a versão salva por outra. A interface informa pendências e falhas, preservando rascunhos locais como recuperação complementar. Rascunho local ainda não enviado não é considerado salvo na nuvem.


## Evolução de 03/12/2026 — colaboração

O modelo passa a seis entidades de domínio. PARTICIPANTES_QUADRO relaciona perfis a quadros com permissão de edição ou visualização; sua PK é (quadro_id, perfil_id). O proprietário continua em QUADROS e é o único que administra acessos. CONVITES_QUADRO pertence a um quadro e registra criador, permissão, expiração, revogação e eventual perfil que o aceitou. Um perfil pode participar de vários quadros; cada quadro pode ter vários participantes e convites. Cada convite tem um criador obrigatório e, antes de aceito, nenhum destinatário vinculado. Após aceitação, há exatamente um destinatário; revogar o convite impede aceitações futuras, e revogar o participante remove o acesso já concedido.

Convites são privados, imprevisíveis, de uso único e válidos por 24 horas. O banco armazena somente o hash do token. Visualizadores não gravam cenas ou imagens. Mudanças de acesso rotacionam a época do canal privado, impedindo novas informações no canal anterior. Cenas persistidas reconciliam elementos por identificador, versão e desempate determinístico; exclusões são mantidas para não ressuscitar elementos antigos. Quadros pessoais mantêm o salvamento com revisão esperada. Username é opcional para preservar perfis existentes e único quando informado. A confirmação de e-mail permanece ativa; cadastro público e Google OAuth aguardam configuração externa.

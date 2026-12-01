"""Academic template reconstruction; source schema is never modified."""
import json,re
from pathlib import Path
from docx import Document
from docx.shared import Cm,Pt,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION_START
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pygments import lex
from pygments.lexers import SqlLexer
from pygments.token import Token
ROOT=Path(__file__).resolve().parents[1]
cat=json.loads((ROOT/'docs/modelo/catalogo-local.json').read_text(encoding='utf-8-sig'))
meta=json.loads((ROOT/'work/capa.json').read_text(encoding='utf-8-sig'))
doc=Document(ROOT/'work/revisao/modelo-professor.docx')
for child in list(doc.element.body):
 if child.tag!=qn('w:sectPr'):doc.element.body.remove(child)
def setup(s,land=False):
 s.page_width=Cm(29.7 if land else 21);s.page_height=Cm(21 if land else 29.7)
 s.left_margin=s.right_margin=Cm(2.54);s.top_margin=s.bottom_margin=Cm(2.54)
 s.footer_distance=Cm(1.1)
 s.different_first_page_header_footer=False
 s.footer.is_linked_to_previous=False
 p=s.footer.paragraphs[0];p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
 f=OxmlElement('w:fldSimple');f.set(qn('w:instr'),'PAGE');p._p.append(f)
 for r in p.runs:r.font.size=Pt(10)
setup(doc.sections[0]);doc.sections[0].different_first_page_header_footer=True
style=doc.styles['Normal'];style.font.name='Arial';style.font.size=Pt(12)
style.paragraph_format.space_after=Pt(8);style.paragraph_format.line_spacing=1.0
for name in ['Heading 1','Heading 2']:
 st=doc.styles[name];st.font.name='Arial';st.font.size=Pt(14 if name=='Heading 1' else 12);st.font.bold=True;st.font.color.rgb=RGBColor(0,0,0)
 st.paragraph_format.keep_with_next=True;st.paragraph_format.space_before=Pt(0);st.paragraph_format.space_after=Pt(10)
def p(t='',size=None,bold=False,center=False,after=8):
 x=doc.add_paragraph();x.paragraph_format.space_after=Pt(after)
 if center:x.alignment=WD_ALIGN_PARAGRAPH.CENTER
 r=x.add_run(t);r.bold=bold
 if size:r.font.size=Pt(size)
 return x
def blank(pt):
 x=p('',after=0);x.paragraph_format.line_spacing=Pt(pt);x.add_run(' ').font.size=Pt(1)
def heading(t):doc.add_heading(t,1)
p(meta['instituicao'],12,center=True,after=0);blank(180)
p('DOCUMENTAÇÃO SIMPLIFICADA\nBANCO DE DADOS',28,True,True,10)
p('SISTEMA EXCALIDRAW CLOUD',16,center=True,after=0);blank(145)
x=p('',11,after=14);x.paragraph_format.tab_stops.add_tab_stop(Cm(10.6));x.add_run('Nome').bold=True;x.add_run('\tTurma   ').bold=True;x.add_run(meta['turma'])
for n in meta['integrantes']:p(n,12,after=6)
blank(95);p('Novembro 2026',11,center=True,after=0)
doc.add_page_break();heading('Apresentação')
paras=[
'O Excalidraw é um editor de desenhos e diagramas utilizado para organizar ideias visualmente. Na aplicação gratuita, parte importante da persistência depende dos dados armazenados no navegador. Quando esses dados são apagados ou o usuário muda de computador, desenhos que não foram exportados podem deixar de estar disponíveis.',
'O Excalidraw Cloud propõe salvar esses desenhos na nuvem, preservando o editor original. O usuário autentica-se, cria e organiza vários quadros, edita desenhos e imagens, salva o conteúdo e pode recuperá-lo em outro navegador. A aplicação também permite importar e exportar arquivos no formato nativo do Excalidraw.',
'O minimundo é formado por quatro entidades de domínio: PERFIS, PASTAS, QUADROS e ARQUIVOS_QUADRO. O perfil representa o usuário cuja identidade é mantida pelo Supabase Auth. Cada perfil pode possuir nenhuma ou várias pastas e nenhum ou vários quadros. Cada pasta e cada quadro têm exatamente um proprietário.',
'Um quadro pode permanecer na raiz ou pertencer a uma pasta de seu proprietário. Uma pasta pode conter vários quadros. O quadro guarda sua cena gráfica e pode ter nenhum ou vários registros de arquivo. Cada registro pertence a um único quadro e identifica uma imagem privada utilizada no desenho. Os elementos gráficos são mantidos em JSONB; seus arquivos de imagem ficam no armazenamento privado.',
'As seguintes regras de negócio orientam o modelo:',
]
for t in paras:p(t)
rules=[
'Cada perfil corresponde a uma identidade externa, sem duplicação de senhas no banco da aplicação.',
'Pastas não têm subpastas. Seus nomes são obrigatórios e únicos por proprietário, sem diferenciar maiúsculas e minúsculas.',
'Cada quadro possui título obrigatório e somente pode ser associado a uma pasta do mesmo proprietário.',
'Cada usuário acessa apenas seus próprios quadros, pastas e arquivos.',
'A revisão do quadro impede que uma edição desatualizada substitua silenciosamente uma edição mais recente.',
'A exclusão de uma pasta preserva os quadros, movendo-os para a raiz. A exclusão de um quadro remove seus registros de arquivo após a limpeza das imagens.',
'Imagens necessárias devem estar salvas antes da confirmação da cena. A exportação nativa deve permitir recuperar o desenho completo.'
]
for i,t in enumerate(rules,1):p(f'{i}. {t}',11,after=5)
s=doc.add_section(WD_SECTION_START.NEW_PAGE);setup(s,True)
heading('Diagrama Entidade Relacionamento (DER) de Nível Lógico')
image=ROOT/'outputs/der-logico-revisado.png'
if not image.exists():raise SystemExit('Aguardando DER revisado do brModelo.')
doc.add_picture(str(image),width=Cm(24.5))
s=doc.add_section(WD_SECTION_START.NEW_PAGE);setup(s)
heading('Dicionário de Dados')
notes={
'id':'Identificador único.', 'nome_exibicao':'Nome de apresentação; de 1 a 100 caracteres, sem espaços externos.',
'proprietario_id':'Perfil proprietário; não admite transferência.', 'nome':'Nome de 1 a 100 caracteres; único por proprietário, sem distinguir maiúsculas.',
'pasta_id':'Pasta opcional do mesmo proprietário. Nulo indica a raiz.', 'titulo':'Título de 1 a 200 caracteres, sem espaços externos; pode repetir.',
'conteudo':'Cena nativa em JSONB, sem os bytes de imagens; objeto com elementos e estado. Limite de 5 MiB.',
'revisao':'Número não negativo, iniciado em 0 e incrementado a cada alteração.',
'ultima_operacao_id':'Identifica a última gravação confirmada.', 'estado':"Valores: ativo ou excluindo. Padrão: ativo.",
'quadro_id':'Quadro ao qual pertence o arquivo.', 'file_id':'Identificador nativo da imagem; de 1 a 128 caracteres.',
'sha256':'Resumo do conteúdo; 64 caracteres hexadecimais minúsculos. Permite reutilizar a imagem no quadro.',
'mime_type':'Tipo de imagem: PNG, JPEG, WebP, GIF, SVG ou AVIF.', 'tamanho_bytes':'Tamanho do arquivo; de 1 byte a 10 MiB.',
'criado_nativo':'Data de criação nativa, em milissegundos; valor não negativo.',
'criado_em':'Data de criação, preenchida automaticamente pelo banco.', 'atualizado_em':'Data da última alteração, atualizada automaticamente pelo banco.'}
def dictionary(t):
 x=p(t['name'].upper(),11,True,after=3);x.paragraph_format.keep_with_next=True
 tab=doc.add_table(rows=1,cols=5);tab.autofit=False
 widths=[3.7,2.7,1.35,2.9,5.27]
 if t['name']=='quadros':widths=[3.7,2.7,1.35,4.1,4.07]
 headers=['Coluna','Tipo','Nulo','Links para','Comentários']
 for c,h in zip(tab.rows[0].cells,headers):c.text=h
 for c in tab.rows[0].cells:
  sh=OxmlElement('w:shd');sh.set(qn('w:fill'),'E4E4E4');c._tc.get_or_add_tcPr().append(sh)
 # Each table stays on one page, so a normal visible header is sufficient.
 for c in t['columns']:
  pk=any(k['type']=='p' and c['name'] in k['columns'] for k in t['constraints'])
  fks=[k for k in t['constraints'] if k['type']=='f' and c['name'] in k['columns']]
  keys=(' (PK)' if pk else '')+(' (FK)' if fks else '')
  typ=c['type'].replace('character varying','varchar').replace('timestamp with time zone','timestamptz')
  links=[]
  for k in fks:
   j=k['columns'].index(c['name']);links.append((('auth.' if k['referencedSchema']=='auth' else '')+k['referencedTable']+'.'+k['referencedColumns'][j]))
  comment=notes[c['name']]
  if pk and len(next(k for k in t['constraints'] if k['type']=='p')['columns'])>1:comment+=' Integra a chave primária composta.'
  if t['name']=='perfis' and c['name']=='id':comment='Identidade gerenciada pelo Supabase Auth; também é a chave do perfil.'
  if t['name']=='quadros' and c['name'] in ('pasta_id','proprietario_id'):comment+=' Integra a FK composta da pasta.'
  row=tab.add_row();row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
  for cell,val in zip(row.cells,[c['name']+keys,typ,'Sim' if c['nullable'] else 'Não','; '.join(links) or '—',comment]):cell.text=val
 for ri,row in enumerate(tab.rows):
  for c,w in zip(row.cells,widths):
   c.width=Cm(w)
   for pp in c.paragraphs:
    pp.paragraph_format.space_after=Pt(3);pp.paragraph_format.space_before=Pt(3)
    pp.paragraph_format.keep_with_next=ri<len(tab.rows)-1
    pp.paragraph_format.keep_together=True
    for r in pp.runs:r.font.name='Arial';r.font.size=Pt(10.5);r.bold=ri==0;r.font.color.rgb=RGBColor(0,0,0)
   borders=OxmlElement('w:tcBorders')
   for edge in ['top','left','bottom','right']:
    e=OxmlElement('w:'+edge);e.set(qn('w:val'),'single');e.set(qn('w:sz'),'8');e.set(qn('w:color'),'000000');borders.append(e)
   c._tc.get_or_add_tcPr().append(borders)
 p('',after=4)
by={t['name']:t for t in cat['tables']}
dictionary(by['perfis']);dictionary(by['pastas'])
doc.add_page_break();dictionary(by['quadros'])
doc.add_page_break();dictionary(by['arquivos_quadro'])
p('PK: chave primária. FK: chave estrangeira. As chaves compostas são identificadas nos comentários. A identidade auth.users é externa e gerenciada pelo Supabase.',10)
doc.add_page_break();heading('Modelo Físico')
p('Os comandos abaixo definem as quatro tabelas, suas chaves, restrições e índices em PostgreSQL. O anexo técnico em arquivo separado, modelo-fisico-completo.sql, contém a migration integral, incluindo atualização de datas, autenticação, funções de gravação, permissões e políticas de segurança do banco e do armazenamento privado.',11)
p('Esses mecanismos complementares integram o modelo físico e são necessários à criação completa do sistema. Permanecem no SQL executável e na documentação técnica do projeto. O código está formatado para leitura; literais adjacentes em linhas distintas preservam o mesmo valor padrão no PostgreSQL.',11)
sql=(ROOT/'supabase/migrations/202611270001_cloud.sql').read_text(encoding='utf-8')
ddl=sql[:sql.index('comment on table')].strip()
# Preserve SQL tokens; wrap only at whitespace outside quoted strings.
def lines_safe(line,limit=78):
 toks=re.findall(r"'(?:''|[^'])*'|\S+|[ \t]+",line)
 out=[];cur=''
 for tok in toks:
  if len(cur)+len(tok)>limit and tok.strip() and cur.strip():out.append(cur.rstrip());cur='  '+tok
  else:cur+=tok
 if cur.strip():out.append(cur.rstrip())
 return out or ['']
literal=re.search(r"'\{\"type\":\"excalidraw\".*?\}'",ddl).group()
chunks=['{'+ '"type":"excalidraw",','"version":2,"source":"excalidraw-cloud",','"elements":[],"appState":{}}']
ddl=ddl.replace(literal,('\n    '.join("'"+s+"'" for s in chunks)))
formatted='\n'.join(y for line in ddl.splitlines() for y in lines_safe(line))
(ROOT/'work/revisao/ddl-formatado.sql').write_text(formatted,encoding='utf-8')
blocks=re.split(r'\n\s*\n',ddl)
for block in blocks:
 if not block.strip():continue
 if block.startswith('--'):continue
 if block.startswith('create table public.quadros'):
  doc.add_page_break();heading('Modelo Físico — continuação')
 is_table=block.startswith('create table')
 rendered=[]
 for line in block.splitlines():rendered.extend(lines_safe(line))
 for i,line in enumerate(rendered):
  pp=doc.add_paragraph();pp.paragraph_format.space_after=Pt(0);pp.paragraph_format.line_spacing=1.0
  pp.paragraph_format.keep_with_next=i<len(rendered)-1;pp.paragraph_format.keep_together=True
  # A single long literal stays intact; scale only that line to the printable width.
  size=9.5
  for token,value in lex(line,SqlLexer()):
   if not value.rstrip('\n'):continue
   rr=pp.add_run(value.rstrip('\n'));rr.font.name='Consolas';rr.font.size=Pt(size)
   if token in Token.Keyword:rr.font.color.rgb=RGBColor.from_string('7A1616');rr.bold=True
   elif token in Token.Literal.String:rr.font.color.rgb=RGBColor.from_string('165A25')
   elif token in Token.Comment:rr.font.color.rgb=RGBColor.from_string('686868')
 p('',after=5)
for root in [doc.styles.element,doc.element]:
 for b in list(root.iter(qn('w:pBdr'))):b.getparent().remove(b)
doc.save(ROOT/'outputs/documentacao-academica-revisada.docx')
print('DOCX revisado gerado.')

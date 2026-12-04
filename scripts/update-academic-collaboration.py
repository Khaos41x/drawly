"""Scoped update of the approved Drawly DOCX; existing layout/styles remain the source."""
from pathlib import Path
from copy import deepcopy
import json,re
from docx import Document
from docx.shared import Cm,Pt,RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pygments import lex
from pygments.lexers import SqlLexer
from pygments.token import Token
ROOT=Path(__file__).resolve().parents[1]
cat=json.loads((ROOT/'docs/modelo/catalogo-remoto.json').read_text(encoding='utf-8'))
by={t['name']:t for t in cat['tables']}
doc=Document(ROOT/'outputs/documentacao-academica-drawly.docx')
def replace(p,text):
 runs=list(p.runs)
 if runs:runs[0].text=text
 else:p.add_run(text)
 for r in runs[1:]:r.text=''
replace(doc.paragraphs[17],'O minimundo é formado por seis entidades de domínio: PERFIS, PASTAS, QUADROS, ARQUIVOS_QUADRO, PARTICIPANTES_QUADRO e CONVITES_QUADRO. O perfil representa a identidade mantida pelo Supabase Auth. Pastas organizam quadros; arquivos preservam suas imagens. Participantes relacionam perfis e quadros por permissão. Convites registram a concessão temporária de acesso privado.')
replace(doc.paragraphs[23],'4. Cada usuário acessa seus próprios quadros ou aqueles em que participa. Somente o proprietário administra acessos; editores alteram o conteúdo e visualizadores apenas o consultam.')
replace(doc.paragraphs[24],'5. Quadros pessoais verificam a revisão antes de gravar. Nos compartilhados, versões dos elementos conciliam alterações concorrentes e preservam exclusões, evitando sobrescrita silenciosa.')
p=deepcopy(doc.paragraphs[26]._p);doc.paragraphs[26]._p.addnext(p)
from docx.text.paragraph import Paragraph
replace(Paragraph(p,doc._body),'8. Convites privados são de uso único, expiram em 24 horas e podem ser revogados. Apenas o hash do segredo é armazenado; revogar um participante interrompe seu acesso às novas informações.')
# Replace only the DER image and make useful space in its existing landscape section.
s=doc.sections[1];s.left_margin=s.right_margin=Cm(1.27);s.top_margin=s.bottom_margin=Cm(1.27)
shape=doc.inline_shapes[0];rid=shape._inline.graphic.graphicData.pic.blipFill.blip.embed
doc.part.related_parts[rid]._blob=(ROOT/'outputs/der-logico-colaboracao.png').read_bytes()
shape.width=Cm(26);shape.height=Cm(26*1350/2100)
notes={
'perfis.username':'Único quando informado; 3 a 30 letras minúsculas, números ou sublinhados. Perfis anteriores são preservados.',
'quadros.colaborativo':'Padrão: false. Ativado pelo proprietário ao gerar convite.',
'quadros.canal_versao':'Época aleatória do canal; muda ao alterar permissões.',
'participantes_quadro.quadro_id':'Quadro compartilhado. Integra a PK composta.',
'participantes_quadro.perfil_id':'Participante convidado. Integra a PK composta.',
'participantes_quadro.permissao':'editor ou visualizador; somente o dono administra.',
'participantes_quadro.criado_em':'Data/hora de concessão; padrão: now().',
'convites_quadro.id':'Identificador do convite; padrão: gen_random_uuid().',
'convites_quadro.quadro_id':'Quadro a que o convite concede acesso.',
'convites_quadro.token_hash':'Hash único de 64 caracteres hexadecimais; não guarda o segredo.',
'convites_quadro.permissao':'editor ou visualizador.',
'convites_quadro.criado_por':'Proprietário que gerou o convite.',
'convites_quadro.criado_em':'Data/hora de criação; padrão: now().',
'convites_quadro.expira_em':'Posterior à criação; padrão: 24 horas.',
'convites_quadro.revogado':'Padrão: false. Bloqueia novas aceitações.',
'convites_quadro.aceito_por':'Destinatário que aceitou; nulo enquanto pendente.',
'convites_quadro.aceito_em':'Data/hora da aceitação; preenchida junto de aceito_por.'}
def row_values(name,c):
 t=by[name];keys=[];links=[]
 for k in t['constraints']:
  if c['name'] not in (k['columns'] or []):continue
  if k['type']=='p':keys.append('PK')
  if k['type']=='f':
   keys.append('FK');j=k['columns'].index(c['name']);links.append(('auth.' if k['referencedSchema']=='auth' else '')+k['referencedTable']+'.'+k['referencedColumns'][j])
 typ=c['type'].replace('character varying','varchar').replace('timestamp with time zone','timestamptz')
 return [c['name']+''.join(' ('+x+')' for x in dict.fromkeys(keys)),typ,'Sim' if c['nullable'] else 'Não','; '.join(links) or '—',notes.get(name+'.'+c['name'],c['description'])]
def add_row(table,values,last=True):
 row=deepcopy(table.rows[-1]._tr);table._tbl.append(row)
 for cell,value in zip(table.rows[-1].cells,values):
  p=cell.paragraphs[0];replace(p,value)
  for extra in cell.paragraphs[1:]:extra._p.getparent().remove(extra._p)
  p.paragraph_format.keep_with_next=not last;p.paragraph_format.keep_together=True
  for run in p.runs:run.bold=False
 if not row.xpath('./w:trPr/w:cantSplit'):row.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
 return row
add_row(doc.tables[0],row_values('perfis',by['perfis']['columns'][-1]))
for c in by['quadros']['columns'][-2:]:add_row(doc.tables[2],row_values('quadros',c))
# Concise comments let the affected QUADROS table remain complete on one page.
compact={'proprietario_id':'Dono imutável; integra a FK composta da pasta.','pasta_id':'Pasta opcional do dono; NULL = raiz. FK composta.','titulo':'1 a 200 caracteres; sem espaços externos.','conteudo':'Cena JSONB até 5 MiB, sem binários.','revisao':'Inteiro não negativo; padrão: 0. Controle de gravação.','ultima_operacao_id':'UUID da última gravação.','estado':'ativo (padrão) ou excluindo.','criado_em':'Criação UTC; padrão: now().','atualizado_em':'Última alteração UTC, automática.','colaborativo':'Padrão: false. Habilita colaboração.','canal_versao':'Época do canal; muda ao alterar permissões.'}
for row in doc.tables[2].rows[1:]:
 key=row.cells[0].text.split(' ')[0]
 if key in compact:replace(row.cells[4].paragraphs[0],compact[key])
for i,row in enumerate(doc.tables[2].rows):
 for cell in row.cells:
  for p in cell.paragraphs:p.paragraph_format.keep_with_next=i<len(doc.tables[2].rows)-1
# The two added dictionary tables copy the approved table's formatting, not a new theme.
legend=next(p for p in doc.paragraphs if p.text.startswith('PK: chave primária.'))
anchor=Paragraph(legend._p.getnext(),doc._body)
def insert_p(text,template=None):
 node=deepcopy((template or next(p for p in doc.paragraphs if p.text=='PERFIS'))._p);anchor._p.addprevious(node);p=Paragraph(node,doc._body);replace(p,text);return p
breakp=insert_p('',doc.paragraphs[33]);breakp.add_run().add_break(__import__('docx').enum.text.WD_BREAK.PAGE)
for name in ['participantes_quadro','convites_quadro']:
 title=insert_p(name.upper());title.paragraph_format.keep_with_next=True
 if name=='convites_quadro':title.paragraph_format.space_before=Pt(10)
 new=deepcopy(doc.tables[3]._tbl)
 for row in list(new.findall(qn('w:tr')))[1:]:new.remove(row)
 # Retain a sample body row solely to clone its approved cell/run formatting.
 sample=deepcopy(doc.tables[3].rows[1]._tr);new.append(sample)
 anchor._p.addprevious(new)
 from docx.table import Table
 table=Table(new,doc._body)
 # Reuse body row for first column, append following rows.
 for index,c in enumerate(by[name]['columns']):
  values=row_values(name,c)
  if index==0:
   for cell,value in zip(table.rows[1].cells,values):replace(cell.paragraphs[0],value)
  else:add_row(table,values,last=index==len(by[name]['columns'])-1)
 for row in table.rows:
  row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
# Start the existing physical chapter directly; avoid an overflowing empty break paragraph.
if anchor._p.xpath('.//w:br[@w:type="page"]'):
 anchor._p.getparent().remove(anchor._p)
next(p for p in doc.paragraphs if p.text=='Modelo Físico').paragraph_format.page_break_before=True
# Existing physical DDL stays; add actual incremental relational commands.
for p in doc.paragraphs:
 if p.text.startswith('Os comandos abaixo definem as quatro tabelas'):
  replace(p,p.text.replace('as quatro tabelas','as tabelas originais e, na complementação, as mudanças incrementais'))
doc.add_page_break();h=doc.add_paragraph('Modelo Físico — complementação',style='Heading 1')
p=doc.add_paragraph('Comandos incrementais efetivamente aplicados em 03/12/2026. O arquivo modelo-fisico-completo.sql inclui a sequência integral das migrations, também com funções de colaboração, convites, segurança e metadados.');p.paragraph_format.space_after=Pt(8)
auth=(ROOT/'supabase/migrations/202612030001_auth_username.sql').read_text(encoding='utf-8')
collab=(ROOT/'supabase/migrations/202612030002_collaboration.sql').read_text(encoding='utf-8')
physical=auth[auth.index('alter table'):auth.index('comment on column')].strip()+'\n\n'+collab[collab.index('alter table'):collab.index('comment on table')].strip()
def wrap(line,limit=78):
 tokens=re.findall(r"'(?:''|[^'])*'|\S+|[ \t]+",line);result=[];current=''
 for token in tokens:
  if len(current)+len(token)>limit and token.strip() and current.strip():result.append(current.rstrip());current='  '+token
  else:current+=token
 if current.strip():result.append(current.rstrip())
 return result or ['']
for block in re.split(r'\n\s*\n',physical):
 lines=[piece for line in block.splitlines() for piece in wrap(line)]
 for i,line in enumerate(lines):
  p=doc.add_paragraph();p.paragraph_format.space_after=Pt(0);p.paragraph_format.line_spacing=1;p.paragraph_format.keep_together=True;p.paragraph_format.keep_with_next=i<len(lines)-1
  for token,value in lex(line,SqlLexer()):
   if not value.rstrip('\n'):continue
   r=p.add_run(value.rstrip('\n'));r.font.name='Consolas';r.font.size=Pt(9.5)
   if token in Token.Keyword:r.font.color.rgb=RGBColor.from_string('7A1616');r.bold=True
   elif token in Token.Literal.String:r.font.color.rgb=RGBColor.from_string('165A25')
 doc.add_paragraph().paragraph_format.space_after=Pt(3)
# OOXML remains editable, and original documents are untouched.
doc.save(ROOT/'outputs/documentacao-academica-colaboracao.docx')
print('Scoped academic update generated')

"""Scoped final academic revision; never changes migrations or production."""
from pathlib import Path
from copy import deepcopy
import re, hashlib, json
from docx import Document
from docx.shared import Cm,Pt,RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from reportlab.platypus import SimpleDocTemplate,Paragraph as RP,Spacer,XPreformatted,KeepTogether
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from pygments import lex
from pygments.lexers import SqlLexer
from pygments.token import Token
from xml.sax.saxutils import escape
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'entrega';OLD=ROOT/'outputs'
d=Document(OLD/'documentacao-academica-colaboracao.docx')
def replace(p,text):
 if p.runs:
  p.runs[0].text=text
  for r in p.runs[1:]:r.text=''
 else:p.add_run(text)
def link(p,label,url):
 h=OxmlElement('w:hyperlink');h.set(qn('r:id'),d.part.relate_to(url,'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink',is_external=True));r=OxmlElement('w:r');pr=OxmlElement('w:rPr');c=OxmlElement('w:color');c.set(qn('w:val'),'1155CC');pr.append(c);u=OxmlElement('w:u');u.set(qn('w:val'),'single');pr.append(u);r.append(pr);t=OxmlElement('w:t');t.text=label;r.append(t);h.append(r);p._p.append(h)
for p in d.paragraphs:
 if p.text=='Novembro 2026':replace(p,'Dezembro 2026')
 if p.text.startswith('O Drawly propõe'):replace(p,p.text.replace('O Drawly propõe','Como MVP acadêmico, o Drawly propõe'))
 if 'modelo-fisico-completo.sql' in p.text:replace(p,p.text.replace('modelo-fisico-completo.sql','Banco.sql'))
p=next(p for p in d.paragraphs if p.text.startswith('Como MVP'))
node=deepcopy(p._p);p._p.addnext(node);p=Paragraph(node,d._body);replace(p,'Aplicação: ');link(p,'drawly-agu.pages.dev','https://drawly-agu.pages.dev');p.add_run(' | Código e guias: ');link(p,'github.com/Khaos41x/drawly','https://github.com/Khaos41x/drawly');p.add_run('. O README orienta o uso e a reprodução independente.');p.paragraph_format.space_after=Pt(5)
# Normalize the inherited file-table header using the matching native header.
old=d.tables[3].rows[0]._tr;old.addprevious(deepcopy(d.tables[0].rows[0]._tr));old.getparent().remove(old)
# Make the table grid, table width and every cell width agree across renderers.
widths=[3.9,2.8,1.25,4.1,3.87]
for table in d.tables:
 table.autofit=False
 tw=table._tbl.tblPr.find(qn('w:tblW'));tw.set(qn('w:type'),'dxa');tw.set(qn('w:w'),str(sum(int(Cm(x).twips) for x in widths)))
 for col,w in zip(table.columns,widths):col.width=Cm(w)
 for i,row in enumerate(table.rows):
  for h in list(row._tr.get_or_add_trPr().findall(qn('w:trHeight'))):h.getparent().remove(h)
  if not row._tr.xpath('./w:trPr/w:cantSplit'):row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
  if i==0 and not row._tr.xpath('./w:trPr/w:tblHeader'):row._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
  for cell,w in zip(row.cells,widths):
   cell.width=Cm(w)
   margins=cell._tc.get_or_add_tcPr().find(qn('w:tcMar'))
   if margins is None:margins=OxmlElement('w:tcMar');cell._tc.get_or_add_tcPr().append(margins)
   for side in ['left','right']:
    edge=OxmlElement('w:'+side);edge.set(qn('w:type'),'dxa');edge.set(qn('w:w'),'80');margins.append(edge)
   for p in cell.paragraphs:
    for old in list(p._p.get_or_add_pPr().findall(qn('w:wordWrap'))):old.getparent().remove(old)
    p.paragraph_format.widow_control=True;p.paragraph_format.keep_together=True
    for name,val in [('suppressAutoHyphens','1')]:
     e=OxmlElement('w:'+name);e.set(qn('w:val'),val);p._p.get_or_add_pPr().append(e)
# Concise descriptions keep semantic constraints without redundant prose.
compact={
'perfis':{'id':'Identidade do Auth; PK e FK.','nome_exibicao':'1 a 100 caracteres, sem espaços externos.','username':'Único; 3 a 30 letras minúsculas, dígitos ou _. Opcional em perfis antigos.'},
'pastas':{'proprietario_id':'Proprietário imutável.','nome':'1 a 100 caracteres; único por dono, sem diferenciar maiúsculas.'},
'quadros':{'proprietario_id':'Dono imutável; FK composta da pasta.','pasta_id':'Pasta opcional do dono; FK composta.','revisao':'Não negativa; padrão: 0. Controle de gravação.','ultima_operacao_id':'UUID da última gravação.'},
'arquivos_quadro':{'quadro_id':'Quadro; integra a PK composta.','file_id':'ID nativo da imagem; integra a PK composta.','sha256':'64 dígitos hexadecimais; identifica os bytes.','mime_type':'PNG, JPEG, WebP, GIF, SVG ou AVIF.','tamanho_bytes':'De 1 byte a 10 MiB.','criado_nativo':'Timestamp nativo em milissegundos; não negativo.'},
'participantes_quadro':{'quadro_id':'Quadro; integra a PK composta.','perfil_id':'Perfil; integra a PK composta.','permissao':'editor ou visualizador.'},
'convites_quadro':{'id':'UUID do convite.','quadro_id':'Quadro do convite.','token_hash':'Hash único: 64 dígitos hexadecimais.','permissao':'editor ou visualizador.','criado_por':'Proprietário que criou o convite.','expira_em':'Posterior à criação; padrão: 24 horas.','revogado':'Padrão: false. Impede a aceitação.','aceito_por':'Perfil destinatário; nulo se pendente.','aceito_em':'Preenchido junto de aceito_por.'}}
for table,name in zip(d.tables,compact):
 for row in table.rows[1:]:
  col=row.cells[0].text.split(' ')[0]
  text=compact[name].get(col)
  if col=='criado_em':text='Criação UTC; padrão: now().'
  if col=='atualizado_em':text='Atualização UTC, automática.'
  if text:replace(row.cells[4].paragraphs[0],text)
  links=row.cells[3].text
  if '; ' in links:replace(row.cells[3].paragraphs[0],links.replace('; ',';\n'))

# Preserve the native image slot and landscape section, with updated native DER.
shape=d.inline_shapes[0];rid=shape._inline.graphic.graphicData.pic.blipFill.blip.embed
d.part.related_parts[rid]._blob=(ROOT/'outputs/der-logico-final.png').read_bytes();shape.width=Cm(26);shape.height=Cm(26*1420/2200)
# Link the full highlighted annex explicitly in the physical model.
p=next(p for p in d.paragraphs if p.text.startswith('Esses mecanismos complementares'))
replace(p,'SQL integral com destaque de sintaxe: ');link(p,'Anexo-SQL.pdf','https://github.com/Khaos41x/drawly/blob/main/entrega/Anexo-SQL.pdf');p.add_run('. O anexo contém todas as migrations, inclusive funções, triggers e políticas RLS. O arquivo Banco.sql mantém a fonte executável integral; os trechos abaixo apresentam a estrutura relacional.')
d.save(OUT/'Drawly.docx')
# An annex with native selectable SQL, formatted without splitting identifiers.
source=(OUT/'Banco.sql').read_text(encoding='utf-8')
def sql_lines(line,limit=90):
 if line.lstrip().startswith('--'):
  import textwrap
  return textwrap.wrap(line.strip()[2:].strip(),limit-3,initial_indent='-- ',subsequent_indent='-- ',break_long_words=False,break_on_hyphens=False) or ['--']
 tokens=re.findall(r"'(?:''|[^'])*'|[A-Za-z_][A-Za-z0-9_$]*(?:\.[A-Za-z_][A-Za-z0-9_$]*)*|\d+(?:\.\d+)?|->>|->|::|<>|!=|>=|<=|\|\||:=|\?&|\?\||\$\$|[^\s]|[ \t]+",line);expanded=[]
 for token in tokens:
  if token.startswith("'") and len(token)>70:
   body=token[1:-1];parts=[]
   while len(body)>64:
    cut=body.rfind(' ',0,64)+1 or body.rfind(',',0,64)+1 or 64
    if body[cut-1:cut+1]=="''":cut-=1
    parts.append("'"+body[:cut]+"'");body=body[cut:]
   parts.append("'"+body+"'")
   for i,part in enumerate(parts):expanded.extend((["\n"] if i else [])+[part])
  else:expanded.append(token)
 out=[];current=''
 for t in expanded:
  if t=='\n':out.append(current.rstrip());current='  ';continue
  if len(current)+len(t)>limit and current.strip() and t.strip():out.append(current.rstrip());current='  '
  current+=t
 if current.strip():out.append(current.rstrip())
 return out or ['']
def colored(line):
 out=''
 for token,value in lex(line,SqlLexer()):
  value=escape(value.rstrip('\n'))
  if token in Token.Comment:out+='<font color="#555555">'+value+'</font>'
  elif token in Token.Keyword:out+='<font color="#7A1616"><b>'+value+'</b></font>'
  elif token in Token.Literal.String:out+='<font color="#165A25">'+value+'</font>'
  elif token in Token.Literal.Number:out+='<font color="#164A75">'+value+'</font>'
  else:out+=value
 return out
styles=getSampleStyleSheet();code=ParagraphStyle('SQL',fontName='Courier',fontSize=9,leading=12,spaceAfter=0);body=ParagraphStyle('Body',fontName='Helvetica',fontSize=10,leading=14,spaceAfter=8)
story=[RP('Anexo técnico — SQL integral do Drawly',styles['Heading1']),RP('Complemento do capítulo Modelo Físico. Fonte: Banco.sql. Inclui integralmente as quatro migrations versionadas: estrutura, integridade, funções, triggers, RLS, Storage e autorização Realtime. Não aplicar os stubs de testes no Supabase.',body),RP('Quebras de linha foram ajustadas entre tokens. Literais SQL longos usam a concatenação nativa de literais adjacentes separados por nova linha, preservando seu valor. Banco.sql permanece byte a byte igual às migrations concatenadas.',body)]
formatted=[]
for block in re.split(r'\n\s*\n',source):
 lines=[p for line in block.splitlines() for p in sql_lines(line)]
 formatted.extend(lines+[''])
 flow=XPreformatted('\n'.join(colored(x) for x in lines),code)
 if len(lines)<=45:story.append(KeepTogether([flow,Spacer(1,7)]))
 else:
  # Larger functions continue at line boundaries, never inside an identifier.
  story.extend([flow,Spacer(1,7)])
def footer(canvas,doc):
 canvas.setFont('Helvetica',8)
 if doc.page>1:canvas.drawString(54,A4[1]-28,'SQL integral — continuação')
 canvas.drawRightString(A4[0]-54,30,f'Anexo SQL — {doc.page}')
SimpleDocTemplate(str(OUT/'Anexo-SQL.pdf'),pagesize=A4,leftMargin=54,rightMargin=54,topMargin=48,bottomMargin=48,title='Drawly — Anexo SQL integral',author='Grupo CEMI 1ºA').build(story,onFirstPage=footer,onLaterPages=footer)
(ROOT/'work/anexo-sql-formatado.sql').write_text('\n'.join(formatted),encoding='utf-8')
print('DOCX corrigido e anexo SQL integral gerados; fontes anteriores preservadas.')

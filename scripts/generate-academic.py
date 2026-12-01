"""Build academic DOCX/Markdown from the applied PostgreSQL catalog and SQL.
Run with the bundled artifact Python runtime. No credentials are consumed.
"""
import argparse, hashlib, json, re
from pathlib import Path
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--catalog', default='docs/modelo/catalogo-local.json')
args = parser.parse_args()
catalog = json.loads((ROOT / args.catalog).read_text(encoding='utf-8-sig'))
metadata_path = ROOT / 'work/capa.json'
metadata = json.loads(metadata_path.read_text(encoding='utf-8-sig')) if metadata_path.exists() else {}
out = ROOT / 'outputs'; out.mkdir(exist_ok=True)
doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = Cm(21), Cm(29.7)
section.top_margin = section.bottom_margin = Cm(2)
section.left_margin = section.right_margin = Cm(2)
normal = doc.styles['Normal']; normal.font.name = 'Calibri'; normal.font.size = Pt(11)
normal.paragraph_format.space_after = Pt(4)
for name in ['Title','Subtitle','Heading 1','Heading 2','Heading 3']:
    doc.styles[name].font.color.rgb = RGBColor(0,0,0)
footer = section.footer.paragraphs[0]; footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
footer.add_run('Excalidraw Cloud  •  ')
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); footer._p.append(field)

def para(text='', style=None):
    return doc.add_paragraph(text, style)

def table(headers, rows):
    t = doc.add_table(rows=1, cols=len(headers)); t.style = 'Table Grid'
    t.autofit = False
    widths = [3.0,3.2,1.4,9.4] if len(headers)==4 else ([1.5,5.4,10.1] if len(headers)==3 else [5.0,12.0])
    for c,w in zip(t.columns,widths): c.width=Cm(w)
    for c,h in zip(t.rows[0].cells, headers):
        c.text = h
        for run in c.paragraphs[0].runs: run.bold = True
        shade = OxmlElement('w:shd'); shade.set(qn('w:fill'), 'EDEDED'); c._tc.get_or_add_tcPr().append(shade)
    repeat = OxmlElement('w:tblHeader'); t.rows[0]._tr.get_or_add_trPr().append(repeat)
    for row in rows:
        tr=t.add_row(); cells=tr.cells
        no_split=OxmlElement('w:cantSplit'); tr._tr.get_or_add_trPr().append(no_split)
        for c,value in zip(cells,row):
            c.text = str(value)
            for p in c.paragraphs:
                p.paragraph_format.space_after = Pt(3)
                for r in p.runs: r.font.size = Pt(9)
    for row in t.rows:
        for c,w in zip(row.cells,widths): c.width=Cm(w)
    return t

def append_md(path, skip_first=False):
    lines = (ROOT/path).read_text(encoding='utf-8-sig').splitlines()
    i = 1 if skip_first else 0
    while i < len(lines):
        line = lines[i]
        if line.startswith('|'):
            group=[]
            while i<len(lines) and lines[i].startswith('|'):
                group.append([x.strip() for x in lines[i].strip('|').split('|')]); i+=1
            if len(group)>1: table(group[0],group[2:])
            continue
        line = re.sub(r'\*\*(.*?)\*\*',r'\1',line)
        if line.startswith('#'):
            n=len(line)-len(line.lstrip('#')); doc.add_heading(line.lstrip('# '),min(3,n))
        elif line.strip(): para(line)
        i+=1

para(metadata.get('instituicao','[INSTITUIÇÃO DE ENSINO — preencher]')).alignment = WD_ALIGN_PARAGRAPH.CENTER
for _ in range(5): para()
doc.add_heading('Documentação simplificada de banco de dados',0).alignment = WD_ALIGN_PARAGRAPH.CENTER
para('Excalidraw Cloud').alignment = WD_ALIGN_PARAGRAPH.CENTER
for _ in range(3): para()
para('Turma: '+metadata.get('turma','[informar turma]'))
for name in metadata.get('integrantes',['[Nome completo dos integrantes — preencher]']): para(name)
for _ in range(3): para()
para('Novembro de 2026').alignment = WD_ALIGN_PARAGRAPH.CENTER
doc.add_page_break()
append_md('docs/minimundo.md')
append_md('docs/requisitos-regras.md')
doc.add_heading('Estado da validação',2)
para('Modelo extraído do catálogo efetivamente aplicado: '+catalog['source']['engine']+'. '+catalog['source']['environment']+'. Os testes locais não substituem OAuth, upload e recuperação no Supabase Cloud. Consulte o relatório de testes para resultados executados e pendências.')
doc.add_page_break()
doc.add_heading('Diagrama Entidade Relacionamento DER de Nível Lógico',1)
para('Diagrama desenvolvido e reaberto no brModelo oficial. O arquivo editável der-logico.brM3 acompanha esta documentação. A entidade auth.users é uma dependência gerenciada pelo Supabase, representada apenas pela chave utilizada.')
image = out/'der-logico.png'
if image.exists(): doc.add_picture(str(image), width=Cm(17))
para('Para consultar nomes e notas pequenas, abrir a exportação original em alta resolução ou o arquivo nativo. As restrições completas constam do dicionário e do modelo físico.')
table(['Origem','Relacionamento e obrigatoriedade'],[
    ['auth.users → perfis','Identidade 1 para 0..1 perfil; perfil exige 1 identidade. Trigger provisiona perfil da aplicação.'],
    ['perfis → pastas','Perfil 1 para 0..N pastas; pasta exige 1 proprietário.'],
    ['perfis → quadros','Perfil 1 para 0..N quadros; quadro exige 1 proprietário.'],
    ['pastas → quadros','Pasta 1 para 0..N quadros; quadro tem 0..1 pasta do mesmo proprietário.'],
    ['quadros → arquivos_quadro','Quadro 1 para 0..N registros de arquivo; registro exige 1 quadro.'],
])
doc.add_page_break(); doc.add_heading('Dicionário de Dados',1)
dictionary = ['# Dicionário de Dados','',f"Fonte: {args.catalog}. {catalog['source']['environment']}.",'']
for t in catalog['tables']:
    doc.add_heading(t['name'],2); para(t['description'])
    dictionary += ['## '+t['name'],'',t['description'],'','| Coluna | Tipo | Nulo | Comentários e relações |','|---|---|---|---|']
    rows=[]
    for c in t['columns']:
        notes=[c.get('description',''), 'NOT NULL; obrigatório.' if not c['nullable'] else 'Opcional; aceita NULL.']
        for k in t['constraints']:
            if c['name'] in k.get('columns',[]):
                if k['type']=='p': notes.append('Chave primária'+(' composta.' if len(k['columns'])>1 else '.'))
                if k['type']=='f': notes.append('FK: '+k['definition']+'.')
                if k['type']=='u': notes.append('UNIQUE: '+', '.join(k['columns'])+'.')
        if c.get('default') is not None: notes.append('Padrão: '+c['default']+'.')
        row=[c['name'],c['type'],'Sim' if c['nullable'] else 'Não',' '.join(notes)]
        rows.append(row); dictionary.append('| '+' | '.join(str(x).replace('|','\\|').replace('\n',' ') for x in row)+' |')
    table(['Coluna','Tipo PostgreSQL','Nulo','Comentários e relações'],rows)
    para('Restrições da tabela:')
    for k in t['constraints']: para(k['name']+': '+k['definition'])
    for idx in catalog.get('indexes',[]):
        if idx.get('tablename')==t['name']:
            para(idx['indexname']+': '+idx['indexdef'])
    dictionary += ['','### Restrições','']+[f"- `{k['name']}`: `{k['definition']}`" for k in t['constraints']]+['']
    dictionary += [f"- `{idx['indexname']}`: `{idx['indexdef']}`" for idx in catalog.get('indexes',[]) if idx.get('tablename')==t['name']]+['']
doc.add_heading('Dependências externas e autorização',2)
para('auth.users.id é UUID e chave primária gerenciada pelo Supabase Auth. perfis.id referencia essa chave com RESTRICT; a exclusão de conta exige limpeza prévia dos recursos. O Storage contém os bytes em bucket privado quadros-imagens, sob caminho proprietário/quadro/SHA-256. Não se recriam os schemas internos do Supabase nas migrations da aplicação.')
para('Todas as tabelas de domínio têm RLS. O cliente autenticado lê somente linhas próprias; mutações são mediadas por funções com autorização explícita e revisão de concorrência. Não são concedidas mutações diretas que contornem o salvamento.')
doc.add_heading('Políticas aplicadas',3)
for p in catalog.get('policies',[]):
    para(f"{p['schemaname']}.{p['tablename']} — {p['policyname']} ({p['cmd']}). Expressão completa no modelo físico SQL.")
(ROOT/'docs/dicionario-dados.md').write_text('\n'.join(dictionary)+'\n',encoding='utf-8')
doc.add_page_break(); doc.add_heading('Modelo Físico',1)
para('SQL PostgreSQL completo, versionado e executado em ordem de migration. Requer projeto Supabase limpo com schemas auth e storage gerenciados. Não aplicar o bootstrap de testes na nuvem. O arquivo .sql separado acompanha a entrega para execução sem alterações de formatação do editor de texto.')
sql_files=sorted((ROOT/'supabase/migrations').glob('*.sql'))
all_sql='\n\n'.join(p.read_text(encoding='utf-8') for p in sql_files)
code_style=doc.styles.add_style('SQL',1); code_style.font.name='Consolas'; code_style.font.size=Pt(8)
code_style.paragraph_format.space_after=Pt(0); code_style.paragraph_format.line_spacing=1
for line in all_sql.splitlines():
    p=para('', 'SQL')
    # Keyword color is syntax highlighting, not decoration in headings.
    parts=re.split(r'\b(create|table|function|returns|begin|end|select|insert|update|delete|from|where|grant|revoke|policy|alter|check|references|primary|foreign|key|not|null|default|unique|constraint|commit|if|then|return|raise|language)\b',line,flags=re.I)
    for ix,part in enumerate(parts):
        r=p.add_run(part)
        if ix%2: r.bold=True; r.font.color.rgb=RGBColor.from_string('1F3970')
        elif line.lstrip().startswith('--'): r.font.color.rgb=RGBColor.from_string('447040')
(out/'modelo-fisico.sql').write_text(all_sql,encoding='utf-8')
doc.add_page_break(); doc.add_heading('Apêndice de validação',1)
report_path=out/'testes-banco-local.json'
if report_path.exists():
    report=json.loads(report_path.read_text(encoding='utf-8-sig'))
    para(f"Testes locais executados: {report['passed']} grupos aprovados. Ambiente: {report['environment']}.")
    for test in report['tests']: para(str(test.get('name',test)))
para('Pendente de validação remota: projeto Supabase, OAuth GitHub, Storage com bytes reais, usuário A/B através da Data API e demonstração em contexto limpo. Não há implantação externa autorizada nesta etapa.')
para('O conteúdo e o DER refletem o catálogo aplicado localmente. Após aplicação remota, extrair novamente o catálogo e regenerar DER/dicionário para concluir a validação de produção.')
# Word's built-in Title style may carry a blue rule; remove all paragraph borders.
for root in [doc.styles.element,doc.element]:
    for border in list(root.iter(qn('w:pBdr'))): border.getparent().remove(border)
doc.save(out/'documentacao-academica.docx')
academic_md=['# Documentação simplificada de banco de dados','', '# Excalidraw Cloud','', (ROOT/'docs/minimundo.md').read_text(encoding='utf-8'),(ROOT/'docs/requisitos-regras.md').read_text(encoding='utf-8'),'# Diagrama Entidade Relacionamento DER de Nível Lógico','', 'Arquivo editável: der-logico.brM3. Exportação: der-logico.png. Gerado do catálogo aplicado; ambiente: '+catalog['source']['environment'], '', '\n'.join(dictionary),'# Modelo Físico','', '```sql',all_sql,'```']
cover_md = [metadata.get('instituicao','[Instituição pendente]'),
            'Turma: '+metadata.get('turma','[informar turma]'),
            '\n'.join('- '+name for name in metadata.get('integrantes',[]))]
academic_md[4:4] = cover_md
(out/'documentacao-academica.md').write_text('\n\n'.join(academic_md),encoding='utf-8')
manifest={'catalog':args.catalog,'catalogSha256':hashlib.sha256((ROOT/args.catalog).read_bytes()).hexdigest(),'migrations':catalog['source'].get('migrations',[]),'tables':len(catalog['tables']),'columns':sum(len(t['columns']) for t in catalog['tables'])}
(out/'consistencia-documentacao.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('DOCX, Markdown, dicionário, SQL e manifesto gerados do catálogo aplicado.')

"""Generate a native .brM3 with official brModelo classes from an applied PostgreSQL catalog.

The Java helper uses the original app's serializer, loader and renderer. It never
fabricates the binary format. Run only on the project's trusted catalog.
"""
from __future__ import annotations
import argparse
import base64
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import textwrap
import urllib.request

ROOT=Path(__file__).resolve().parents[1]
OFFICIAL_JAR='https://brmodelo.com/brModelo.jar'

def generate(catalog_path:Path,prefix:Path):
    catalog=json.loads(catalog_path.read_text(encoding='utf-8-sig'))
    tables=catalog['tables']
    by_name={t['name']:t for t in tables}
    expected={'perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro'}
    if not expected.issubset(by_name):
        raise ValueError(f'Missing domain tables: {expected-set(by_name)}')
    rows=[]
    def emit(kind,*cells):
        rows.append(kind+'\t'+'\t'.join(base64.b64encode(str(c).encode()).decode() for c in cells))
    emit('T','auth.users')
    emit('C','auth.users','id','uuid','false','','Identidade externa gerenciada pelo Supabase Auth; somente a PK referenciada.')
    emit('K','auth.users','users_pkey','p','id','Identidade externa; não recriada pela aplicação.')
    # A partial unique index over non-null usernames is represented logically as UNIQUE.
    emit('K','perfis','perfis_username_unique','u','username','UNIQUE username WHERE username IS NOT NULL')
    for name in ['perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro']:
        table=by_name[name]
        emit('T',name)
        for col in table['columns']:
            emit('C',name,col['name'],col['type'].replace('character varying','varchar').replace('timestamp with time zone','timestamptz'),str(col['nullable']).lower(),col.get('default') or '',col.get('description') or '')
    def kind(c):
        raw=c['type'].lower()
        return {'primary key':'p','foreign key':'f','unique':'u','check':'c'}.get(raw,raw)
    for name in ['perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro']:
        for c in by_name[name]['constraints']:
            if kind(c) in ('p','u'):
                emit('K',name,c['name'],kind(c),','.join(c['columns']),c['definition'])
    # A partial unique index over non-null usernames is represented logically as UNIQUE.
    emit('K','perfis','perfis_username_unique','u','username','UNIQUE username WHERE username IS NOT NULL')
    for name in ['perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro']:
        table=by_name[name]
        for c in table['constraints']:
            if kind(c)=='f':
                target=c['referencedTable']
                if c.get('referencedSchema')=='auth':target='auth.'+target
                nullable=any(col['nullable'] for col in table['columns'] if col['name'] in c['columns'])
                child_unique=any(kind(k) in ('p','u') and set(k['columns'])==set(c['columns']) for k in table['constraints'])
                emit('F',name,c['name'],','.join(c['columns']),target,','.join(c['referencedColumns']),c['definition'],str(nullable).lower(),str(child_unique).lower())
    note_lines=0
    for name in ['perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro']:
        lines=[f'RESTRIÇÕES — {name}', '']
        for c in by_name[name]['constraints']:
            typ=kind(c)
            if typ in ('p','f','u'):
                lines.extend(textwrap.wrap(c['definition'],width=80,break_long_words=False,break_on_hyphens=False))
            elif typ=='c':
                lines.extend(textwrap.wrap(c['definition'],width=80,break_long_words=False,break_on_hyphens=False))
        indexes=by_name[name].get('indexes',[])+[idx for idx in catalog.get('indexes',[]) if idx.get('tablename')==name]
        for idx in indexes:
            definition=idx.get('definition',idx.get('indexdef','')) if isinstance(idx,dict) else str(idx)
            if 'UNIQUE' in definition and 'lower' in definition:
                lines.extend(textwrap.wrap(definition,width=80,break_long_words=False,break_on_hyphens=False))
        lines += ['','DEFAULT e políticas RLS: consulte o dicionário e o SQL versionado.']
        height=28+23*len(lines)
        emit('N','\n'.join(lines),height)
        note_lines+=height+28
    source=catalog.get('source',{})
    source_text='Fonte: catálogo PostgreSQL aplicado localmente (PGlite), com Auth/Storage de teste. Não comprova Supabase remoto. '
    if source.get('environment') and 'remote' in str(source['environment']).lower():
        source_text='Fonte: catálogo do projeto Supabase dedicado após aplicação das migrations. '
    digest=hashlib.sha256(catalog_path.read_bytes()).hexdigest()
    emit('S',source_text+'SHA-256 do catálogo: '+digest)
    output_dir=prefix.resolve().parent
    output_dir.mkdir(parents=True,exist_ok=True)
    tool_dir=ROOT/'work'/'brmodelo-tools'
    tool_dir.mkdir(parents=True,exist_ok=True)
    tsv=tool_dir/'catalogo.tsv'
    tsv.write_text('\n'.join(rows)+'\n',encoding='utf-8')
    jar=ROOT/'work'/'brModelo.jar'
    if not jar.exists():
        urllib.request.urlretrieve(OFFICIAL_JAR,jar)
    for binary in ('java','javac'):
        if not shutil.which(binary):raise RuntimeError(f'{binary} não encontrado no PATH; requer Java JDK portátil ou já instalado.')
    subprocess.run(['javac','-encoding','UTF-8','-cp',str(jar),'-d',str(tool_dir),str(ROOT/'scripts'/'BrModeloCollaboration.java')],check=True)
    import os
    subprocess.run(['java','-Djava.awt.headless=true','-cp',str(tool_dir)+os.pathsep+str(jar),'BrModeloCollaboration',str(tsv),str(prefix.resolve())],cwd=tool_dir,check=True)
    report=Path(str(prefix)+'-verificacao.txt')
    with report.open('a',encoding='utf-8') as out:
        out.write(f'Catálogo: {catalog_path.as_posix()}\nSHA-256 catálogo: {digest}\nJAR oficial: {OFFICIAL_JAR}\nSHA-256 JAR: {hashlib.sha256(jar.read_bytes()).hexdigest()}\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catalog',type=Path,default=ROOT/'docs'/'modelo'/'catalogo-local.json')
    parser.add_argument('--output',type=Path,default=ROOT/'outputs'/'der-logico-colaboracao')
    args=parser.parse_args()
    generate(args.catalog,args.output)

"""Reconstruct Word PDF as native selectable text and vector rules.

Uses the exact positions/fonts from the Word export, without rasterizing pages.
Only the brModelo diagram remains its original embedded high-resolution image.
"""
from pathlib import Path
from io import BytesIO
import pymupdf as fitz
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

ROOT=Path(__file__).resolve().parents[1]
fonts=Path('C:/Windows/Fonts')
mapping={'Arial':'arial.ttf','Arial-Bold':'arialbd.ttf','Arial-Italic':'ariali.ttf',
         'Arial-BoldItalic':'arialbi.ttf','Consolas':'consola.ttf','Consolas-Bold':'consolab.ttf',
         'CourierNew':'cour.ttf','CourierNew-Bold':'courbd.ttf'}
for name,file in mapping.items():pdfmetrics.registerFont(TTFont(name,str(fonts/file)))
src=fitz.open(ROOT/'work/revisao/word-refinamentos.pdf')
out=canvas.Canvas(str(ROOT/'outputs/documentacao-academica-revisada.pdf'))
out.setTitle('Documentação Simplificada Banco de Dados — Excalidraw Cloud')
def fontname(raw):
    family='Consolas' if 'Consolas' in raw else ('CourierNew' if 'Courier' in raw else 'Arial')
    if 'Bold' in raw:family+='-Bold'
    if 'Italic' in raw and family.startswith('Arial'):family+='Italic' if '-Bold' in family else '-Italic'
    return family
for page in src:
    h=page.rect.height;out.setPageSize((page.rect.width,h))
    for draw in page.get_drawings():
        path=out.beginPath()
        for item in draw['items']:
            if item[0]=='l':path.moveTo(item[1].x,h-item[1].y);path.lineTo(item[2].x,h-item[2].y)
            elif item[0]=='re':r=item[1];path.rect(r.x0,h-r.y1,r.width,r.height)
            elif item[0]=='qu':
                pts=[item[1].ul,item[1].ur,item[1].lr,item[1].ll];path.moveTo(pts[0].x,h-pts[0].y)
                for p in pts[1:]:path.lineTo(p.x,h-p.y)
                path.close()
            elif item[0]=='c':
                p,a,b,z=item[1:];path.moveTo(p.x,h-p.y);path.curveTo(a.x,h-a.y,b.x,h-b.y,z.x,h-z.y)
        if draw.get('fill') is not None:out.setFillColorRGB(*draw['fill'])
        if draw.get('color') is not None:out.setStrokeColorRGB(*draw['color'])
        out.setLineWidth(draw.get('width') or .5)
        out.drawPath(path,stroke=int(draw.get('color') is not None),fill=int(draw.get('fill') is not None))
    for block in page.get_text('dict')['blocks']:
        if block['type']==1:
            x0,y0,x1,y1=block['bbox'];out.drawImage(ImageReader(BytesIO(block['image'])),x0,h-y1,x1-x0,y1-y0)
        elif 'lines' in block:
            for line in block['lines']:
                for span in line['spans']:
                    color=span['color'];out.setFillColorRGB(((color>>16)&255)/255,((color>>8)&255)/255,(color&255)/255)
                    out.setFont(fontname(span['font']),span['size'])
                    x,y=span['origin'];out.drawString(x,h-y,span['text'])
    out.showPage()
out.save()
check=fitz.open(ROOT/'outputs/documentacao-academica-revisada.pdf')
assert len(check)==8
assert check[2].rect.width>check[2].rect.height
assert all(p.get_text().strip() for i,p in enumerate(check) if i!=2)
assert 'pastas.proprietario_id' in check[4].get_text()
print('PDF: 8 páginas; texto nativo pesquisável; DER em paisagem; vínculo sem quebra.')

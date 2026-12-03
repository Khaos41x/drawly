"""Create the Drawly copy of the approved DOCX without rebuilding its layout.

Render/export the result before delivery; the original remains unchanged.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from lxml import etree

root = Path(__file__).resolve().parents[1]
source = root / "outputs/documentacao-academica-revisada.docx"
target = root / "outputs/documentacao-academica-drawly.docx"
count = 0
with ZipFile(source) as original, ZipFile(target, "w", ZIP_DEFLATED) as revised:
    for item in original.infolist():
        data = original.read(item.filename)
        if item.filename.endswith(".xml"):
            tree = etree.fromstring(data)
            for node in tree.iter():
                if node.text:
                    for before, after in [("Excalidraw Cloud", "Drawly"), ("EXCALIDRAW CLOUD", "DRAWLY")]:
                        count += node.text.count(before)
                        node.text = node.text.replace(before, after)
            data = etree.tostring(tree, xml_declaration=True, encoding="UTF-8", standalone=True)
        revised.writestr(item, data)
if count != 2:
    raise RuntimeError(f"Revalidate the approved source: expected two replacements, found {count}")
print("Drawly DOCX: two nominal replacements; existing paragraph/run formatting retained.")

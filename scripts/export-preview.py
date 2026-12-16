from pathlib import Path
import re
root=Path.cwd()
html=(root/'dist/index.html').read_text()
def script(m):
    s=(root/'dist'/m.group(1)).read_text()
    return '<script defer>'+re.sub(r'</script',r'<\\/script',s,flags=re.I)+'</script>'
def style(m):
    return '<style>'+ (root/'dist'/m.group(1)).read_text()+'</style>'
# Inline scripts at the end of body to execute after the root exists.
scripts=[]
def collect(m): scripts.append(script(m)); return ''
html=re.sub(r'<script defer src="\./([^"]+)"></script>',collect,html)
html=re.sub(r'<link href="\./([^"]+)" rel="stylesheet">',style,html)
html=html.replace('</body>', ''.join(scripts)+'</body>')
(root/'aurora-preview.html').write_text(html)
print('inline preview:',(root/'aurora-preview.html').stat().st_size)

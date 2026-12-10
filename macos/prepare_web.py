import json
from pathlib import Path
import shutil
import sys

source = Path(sys.argv[1]).resolve()
root = Path(__file__).resolve().parent
assets = root / 'app/assets'
www = assets / 'www'
assets.mkdir(exist_ok=True)
shutil.copytree(source / 'www', www, dirs_exist_ok=True)
for name in ('branding.css', 'icon.png', 'LICENSE'):
    shutil.copyfile(source / name, assets / name)
shutil.copyfile(source / 'web-source/LICENSE', assets / 'LICENSE-jellyfin-web')
p = www / 'index.html'
html = p.read_text()
from re import subn
for pattern, replacement in (
    (r'<meta[^>]+http-equiv="Content-Security-Policy"[^>]*>', ''),
    (r'<script src="\$WEBAPIS/webapis/webapis\.js"></script>', ''),
    (r'<script>window\.appMode=.*?</script>', ''),
    (r'<script src="\.\./tizen\.js"(?:\s+defer(?:="")?)?></script>', '<script src="../desktop.js"></script>'),
):
    html, count = subn(pattern, replacement, html, count=1)
    if count != 1:
        raise SystemExit(f'Shell marker missing: {pattern}')
html = html.replace('JellyH TV', 'JellyH')
p.write_text(html)
(assets / 'desktop.js').write_text("'use strict';\nwindow.JellyHTvPreview = true;\nlocalStorage.setItem('layout', 'desktop-legacy');\n")
p = www / 'config.json'
config = json.loads(p.read_text())
config['multiserver'] = True
# The desktop build does not load the external Cast sender script.
config['plugins'] = [p for p in config['plugins'] if p != 'chromecastPlayer/plugin']
assert not config['servers'], 'Never bundle a private server address'
p.write_text(json.dumps(config,indent=2) + '\n')
print(f'JellyH desktop: {sum(p.is_file() for p in www.rglob("*"))} web assets, inline TV setup removed')

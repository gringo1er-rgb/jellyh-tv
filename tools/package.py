import subprocess
import tarfile
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / 'out'
out.mkdir(exist_ok=True)
web = root / 'web-source'
version = ET.parse(root/'config.xml').getroot().attrib['version']
app_files = ['config.xml','index.html','tizen.js','icon.png','LICENSE']

def tracked(repo):
    paths = subprocess.check_output(['git', 'ls-files', '-z'], cwd=repo).decode().split('\0')
    return [p for p in paths if p and (repo / p).is_file()]

sources = out / 'sources.tar.gz'
with tarfile.open(sources, 'w:gz') as archive:
    for subdir, prefix in ((root,Path()), (web, Path('web-source'))):
        extra = (['INSTALLATION.fr.md', 'tools/package.py', *('tests/'+p.name for p in sorted((root/'tests').iterdir()) if p.is_file())]
                 if subdir == root else ['webpack.jellyh.cjs', *[str(p.relative_to(web)) for p in sorted((web/'src/apps/legacy/controllers').rglob('*')) if p.is_file() and any(part.startswith('jellyh') for part in p.relative_to(web).parts)]])
        for p in sorted(set(tracked(subdir) + extra)):
            archive.add(subdir/p, str(prefix/p), recursive=False)

artifact = out/f'JellyH-TV-{version}-a-signer.zip'
with zipfile.ZipFile(artifact, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=5) as z:
    z.write(root/'INSTALLATION.fr.md', 'INSTALLATION.fr.md')
    z.write(sources, 'sources.tar.gz', compress_type=zipfile.ZIP_STORED)
    for f in app_files:
        z.write(root/f, 'app/'+f)
    z.write(web/'LICENSE', 'app/LICENSE-jellyfin-web')
    for f in sorted((root/'www').rglob('*')):
        if f.is_file():
            z.write(f, 'app/'+f.relative_to(root).as_posix())

with zipfile.ZipFile(artifact) as z:
    assert z.testzip() is None
    paths = z.namelist()
    assert all('node_modules/' not in p and '/.git/' not in p for p in paths)
    ns = {'t':'http://tizen.org/ns/widgets'}
    config = ET.fromstring(z.read('app/config.xml'))
    assert config.attrib['version'] == version
    app = config.find('t:application', ns)
    assert app is not None and app.attrib['id'] == 'JellyH4T01.JellyHTV'
    assert 'app/www/index.html' in paths and 'app/www/main.jellyfin.bundle.js' in paths
    assert b'JellyHTvPreview = true' in z.read('app/tizen.js')
    assert not any('signature' in p.lower() and p.endswith('.xml') for p in paths)
    print(f'{artifact} : {len(paths)} entrées, {artifact.stat().st_size} octets, CRC valides, non signé')

wgt = out/f'JellyH-TV-{version}-unsigned.wgt'
with zipfile.ZipFile(artifact) as src, zipfile.ZipFile(wgt, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=5) as dst:
    for path in src.namelist():
        if path.startswith('app/'):
            dst.writestr(path.removeprefix('app/'), src.read(path))
with zipfile.ZipFile(wgt) as z:
    assert z.testzip() is None
    assert z.read('config.xml') == (root/'config.xml').read_bytes()
    assert 'www/index.html' in z.namelist() and 'www/main.jellyfin.bundle.js' in z.namelist()
    print(f'{wgt} : {len(z.namelist())} entrées, {wgt.stat().st_size} octets, CRC valides')

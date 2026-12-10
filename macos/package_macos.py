import hashlib
from pathlib import Path
import plistlib
import shutil
import struct
import subprocess
import sys
import tempfile
from zipfile import ZipFile

from PIL import Image

archive = Path(sys.argv[1]).resolve()
signer = Path(sys.argv[2]).resolve()
root = Path(__file__).resolve().parent
app_source = root / 'app'
out = root / 'out'
out.mkdir(exist_ok=True)
assert hashlib.file_digest(archive.open('rb'), 'sha256').hexdigest() == '6ccded869a1211225ae94258a0988429fe02aedbdafd979e09fb91c9445a01b3'


def verify_ad_hoc(bundle):
    contents = bundle / 'Contents'
    info = contents / 'Info.plist'
    binary = contents / 'MacOS' / plistlib.loads(info.read_bytes())['CFBundleExecutable']
    raw = binary.read_bytes()
    assert struct.unpack_from('<II', raw) == (0xfeedfacf, 0x0100000c)
    pos = 32
    for _ in range(struct.unpack_from('<I', raw, 16)[0]):
        cmd, size = struct.unpack_from('<II', raw, pos)
        if cmd == 0x1d:
            start = struct.unpack_from('<I', raw, pos + 8)[0]
            break
        pos += size
    else:
        raise ValueError(f'No signature in {binary}')
    magic, _, count = struct.unpack_from('>III', raw, start)
    assert magic == 0xfade0cc0
    for i in range(count):
        kind, offset = struct.unpack_from('>II', raw, start + 12 + i*8)
        if kind == 0:
            directory = start + offset
            break
    else:
        raise ValueError(f'No CodeDirectory in {binary}')
    magic, _, _, flags, hashes, _, special, slots, limit = struct.unpack_from('>9I', raw, directory)
    hashsize, algo, _, power = struct.unpack_from('4B', raw, directory + 36)
    assert magic == 0xfade0c02 and flags & 2 and (hashsize, algo) == (32, 2)
    pagesize = 1 << power
    assert limit == start and slots == (start + pagesize - 1) // pagesize
    hashes += directory
    for i in range(slots):
        expected = raw[hashes+i*32:hashes+(i+1)*32]
        assert expected == hashlib.sha256(raw[i*pagesize:min((i+1)*pagesize,limit)]).digest()
    for slot, path in ((1,info), (3,contents/'_CodeSignature/CodeResources')):
        assert special >= slot
        assert raw[hashes-slot*32:hashes-(slot-1)*32] == hashlib.sha256(path.read_bytes()).digest()

with tempfile.TemporaryDirectory(prefix='jellyh-mac-package-') as name:
    work = Path(name)
    subprocess.run(['unzip', '-q', str(archive), '-d', str(work)],check=True)
    bundle = work / 'JellyH.app'
    (work / 'Electron.app').rename(bundle)
    resources = bundle / 'Contents/Resources'
    (resources / 'default_app.asar').unlink()
    shutil.copytree(app_source, resources / 'app')
    for name in ('LICENSE','LICENSES.chromium.html'):
        shutil.copyfile(work/name, resources/('Electron-'+name))
    Image.open(app_source / 'assets/icon.png').save(resources / 'JellyH.icns')
    plist = bundle / 'Contents/Info.plist'
    settings = plistlib.loads(plist.read_bytes())
    settings.update(CFBundleName='JellyH', CFBundleDisplayName='JellyH',
        CFBundleIdentifier='app.jellyh.desktop', CFBundleIconFile='JellyH.icns',
        CFBundleShortVersionString='0.1.0', CFBundleVersion='0.1.0',
        NSLocalNetworkUsageDescription='JellyH se connecte au serveur Jellyfin que vous indiquez.')
    plist.write_bytes(plistlib.dumps(settings, fmt=plistlib.FMT_BINARY))
    frameworks = bundle / 'Contents/Frameworks'
    helpers = sorted(frameworks.glob('Electron Helper*.app'))
    for helper in helpers:
        info = helper / 'Contents/Info.plist'
        fields = plistlib.loads(info.read_bytes())
        fields['CFBundleExecutable'] = helper.stem
        suffix = helper.stem.removeprefix('Electron Helper').strip(' ()').lower()
        fields['CFBundleIdentifier'] = 'app.jellyh.desktop.helper' + ('.' + suffix if suffix else '')
        info.write_bytes(plistlib.dumps(fields,fmt=plistlib.FMT_BINARY))
    subprocess.run([str(signer), 'sign', '-C', '/dev/null', str(bundle)], check=True)
    # Validate the ad-hoc Mach-O pages and the signed Info.plist/resource slots.
    for signed in (bundle, *helpers):
        verify_ad_hoc(signed)
    result = out / 'JellyH-macOS-0.1.0-arm64.zip'
    if result.exists():
        result.unlink()
    subprocess.run(['zip','-q','-r','-y',str(result),bundle.name],cwd=work,check=True)
    with ZipFile(result) as z:
        assert z.testzip() is None
        assert z.read('JellyH.app/Contents/Resources/app/main.cjs') == (app_source / 'main.cjs').read_bytes()
        assert z.read('JellyH.app/Contents/Info.plist') == plist.read_bytes()
        assert z.read('JellyH.app/Contents/MacOS/Electron')[:4] == b'\xcf\xfa\xed\xfe'
        assert int.from_bytes(z.read('JellyH.app/Contents/MacOS/Electron')[4:8], 'little') == 0x0100000c, 'The package must be native Apple Silicon'
        assert z.getinfo('JellyH.app/Contents/Frameworks/Electron Framework.framework/Versions/Current').external_attr >> 28 == 0xa
    print(result, result.stat().st_size, hashlib.file_digest(result.open('rb'), 'sha256').hexdigest())

"""Wrap the already verified Linux packages; never build or change their bytes."""
import gzip
import hashlib
import io
import json
import os
import posixpath
import tarfile
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent
PACKAGES = HERE.parent / 'hallmark-review/linux-build/packages'
if os.name == 'nt':
    PACKAGES = Path('\\\\?\\' + str(PACKAGES))
FIXED = {
    'user': ('d3aa6a45e88e76ddf4397b41551282d12e8a6e06f497f03d97f39193c2265ba8', 'e5426204cf78576aae7d7541385730e6cfbbfa33a448900fb77e20c02a4601be'),
    'admin': ('95c856b8cab0d5ded83701f0e46b7bf2d69e61f59fbdc09ae2d18e85c7eb860c', '693468b35593308dd8422b9c43302914143ef6748660a413f66272769ae41e0d'),
}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def safe_path(value):
    p = PurePosixPath(value)
    assert value and not p.is_absolute() and '..' not in p.parts
    assert str(p) == value and '\\' not in value and ':' not in value
    return value

def add_bytes(archive, name, data):
    entry = tarfile.TarInfo(name)
    entry.size = len(data)
    entry.mode = 0o644
    entry.mtime = 0
    archive.addfile(entry, io.BytesIO(data))

def main():
    sites = {}
    for role, (manifest_hash, tree_hash) in FIXED.items():
        root = PACKAGES / (role + '-web')
        raw = (root / 'package-manifest.json').read_bytes()
        assert digest(raw) == manifest_hash
        manifest = json.loads(raw)
        assert manifest['platform'] == 'linux' and manifest['architecture'] == 'x64'
        assert manifest['app'] == role + '-web'
        rows, paths = [], set()
        for item in manifest['files']:
            name = safe_path(item['path'])
            assert name not in paths
            paths.add(name)
            file = root / name
            assert file.is_file() and not file.is_symlink()
            assert file.resolve().is_relative_to(root.resolve())
            data = file.read_bytes()
            assert len(data) == item['bytes'] and digest(data) == item['sha256']
            rows.append(name + '\0' + str(len(data)) + '\0' + item['sha256'])
        for item in manifest['relativeLinks']:
            name, target = safe_path(item['path']), item['target']
            assert name not in paths and not target.startswith('/') and '\\' not in target
            paths.add(name)
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
            assert not resolved.startswith('../') and resolved != '..'
            file = root / name
            assert file.is_symlink() and os.readlink(file).replace('\\', '/') == target
            assert file.resolve(strict=True).is_relative_to(root.resolve())
            rows.append('LINK\0' + name + '\0' + target + '\0' + item['type'])
        assert digest('\n'.join(sorted(rows)).encode()) == tree_hash
        destination = HERE / (role + '.tar.gz')
        # Exclusive creation avoids replacing an already sealed release archive.
        with destination.open('xb') as output:
            with gzip.GzipFile(filename='', mode='wb', fileobj=output, mtime=0, compresslevel=6) as gz:
                with tarfile.open(fileobj=gz, mode='w', format=tarfile.PAX_FORMAT) as archive:
                    prefix = role + '/standalone/'
                    add_bytes(archive, prefix + 'package-manifest.json', raw)
                    for item in sorted(manifest['files'], key=lambda i: i['path']):
                        data = (root / item['path']).read_bytes()
                        assert digest(data) == item['sha256'] and len(data) == item['bytes']
                        add_bytes(archive, prefix + item['path'], data)
                    for item in sorted(manifest['relativeLinks'], key=lambda i: i['path']):
                        entry = tarfile.TarInfo(prefix + item['path'])
                        entry.type, entry.linkname, entry.mode = tarfile.SYMTYPE, item['target'], 0o777
                        archive.addfile(entry)
        data = destination.read_bytes()
        sites[role] = {'file': destination.name, 'sha256': digest(data).upper(), 'bytes': len(data), 'manifestSha256': manifest_hash.upper(), 'treeSha256': tree_hash.upper()}
    receipt = {'status': 'PASS_VERIFIED_LINUX_ARCHIVES', 'productCommit': '830f5f4acd49547d10d0af01bc197d92a8f48160', 'sites': sites, 'rebuilt': False}
    (HERE / 'pack-success.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(receipt))

if __name__ == '__main__':
    main()

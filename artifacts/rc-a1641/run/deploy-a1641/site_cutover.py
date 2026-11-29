"""Sealed A1.641 website-only receiver. Does not migrate or restart the API."""
import argparse
import hashlib
import http.client
import json
import os
import posixpath
import re
import shutil
import socket
import ssl
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path, PurePosixPath
from urllib.parse import quote

BASE = Path('/opt/enhe-trial/releases')
OLD = BASE / 'a1640-sites'
NEW = BASE / 'a1641-sites'
NGINX = Path('/etc/nginx')
ACTIVE = NGINX / 'sites-enabled/enhe-tongxin.com'
OLD_CONF = NGINX / 'enhe-release-a1640-sites/website.conf'
NEW_CONF = NGINX / 'enhe-release-a1641-sites/website.conf'
SYSTEM = Path('/etc/systemd/system')
STATE = Path('/var/lib/enhe-a1641-sites-state.json')
LOCK = Path('/run/enhe-a1641-sites.lock')
API_LINKS = (NGINX / 'sites-enabled/zz-enhe-web-backend-a1579',
             NGINX / 'sites-enabled/zz-enhe-api-tls-a1482')
API_UNIT = SYSTEM / 'enhe-trial-api-a1640.service'
PROVIDER_STATE = Path('/var/lib/private/enhe-model-providers')
PORTS = {'user': (18241, 18251), 'admin': (18242, 18252)}
NODE_SHA = '67CA5783FEBB8BF85736C79FCDD92C8D6D465A0EB2A082672BCDFA76A506751C'
FONT_SHA = '6C7D5864C661516E1F400D9F21E4297F2E2A0719909691E29607CC4EF484A9F4'
LICENSE_SHA = 'B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7'
TEMPLATE_SHA = {
    'website': 'C3376F4BE227802D3663EFECB4DB692639BE3868876D5D6298923ABDDD688F86',
    'user': 'BFA2B5BDF0D1371E20F784C0437778CC200F429014BA9B299294CBF8700E8B2E',
    'admin': '1C256961D76B8281C017CFD4A7601F529E7FEAA76CE47257DD8F28111096B345',
}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest().upper()


def stream_hash(stream):
    h = hashlib.sha256()
    while chunk := stream.read(2 ** 20):
        h.update(chunk)
    return h.hexdigest().upper()


def file_hash(path):
    with path.open('rb') as stream:
        return stream_hash(stream)


def plain(path):
    need(path.resolve(strict=True) == path and stat.S_ISREG(path.lstat().st_mode), 'Expected plain regular file')
    return path


def stable_directory(path):
    need(path.is_dir() and path.resolve(strict=True) == path, 'Unexpected directory')
    for item in (path, *path.parents):
        st = item.stat()
        need(st.st_uid == 0 and not st.st_mode & 0o022, 'Directory ownership or permissions differ')


def fixed_write(path, data, mode=0o644):
    stable_directory(path.parent)
    if os.path.lexists(path):
        need(plain(path).read_bytes() == data and stat.S_IMODE(path.stat().st_mode) == mode, 'Existing release file differs')
        return
    with path.open('xb') as out:
        os.fchmod(out.fileno(), mode)
        out.write(data)
        out.flush()
        os.fsync(out.fileno())


def cmd(*args):
    result = subprocess.run(list(args), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    need(result.returncode == 0, 'Failed: ' + ' '.join(args[:2]))


def unit(role, version):
    need(role in PORTS and version in ('a1640', 'a1641'), 'Unsupported website service')
    return f'enhe-trial-{role}-web-{version}.service'


def replace(text, before, after, count):
    need(text.count(before) == count, 'Template occurrence differs')
    return text.replace(before, after)


def new_unit(text, role):
    need(role in PORTS, 'Only web units are allowed')
    need('DynamicUser=yes' in text and 'NoNewPrivileges=yes' in text and 'WantedBy=multi-user.target' in text, 'Web sandbox differs')
    before, after = PORTS[role]
    text = replace(text, str(OLD), str(NEW), 2)
    text = replace(text, f'PORT={before}', f'PORT={after}', 1)
    if role == 'admin':
        # Both versions share the existing protected provider directory. Reuse
        # the currently allocated dynamic identity, without creating an account
        # or allowing systemd to chown that directory to a new release identity.
        need(not re.search(r'^(?:User|Group)=', text, re.MULTILINE), 'Unexpected explicit admin identity')
        text = replace(text, '[Service]\n', '[Service]\nUser=enhe-trial-admin-web-a1640\nGroup=enhe-trial-admin-web-a1640\n', 1)
    return text


def new_config(config):
    for role, count in (('user', 4), ('admin', 6)):
        before, after = PORTS[role]
        config = replace(config, f'proxy_pass http://127.0.0.1:{before};', f'proxy_pass http://127.0.0.1:{after};', count)
    return replace(config, '^/(?:web|visitor|api-local)(?:/|$)', '^/(?:web|visitor|api-local|fonts)(?:/|$)', 1)


def verify_old_website():
    website = plain(OLD_CONF).read_bytes()
    need(digest(website) == TEMPLATE_SHA['website'], 'Existing website template differs')
    return website


def templates():
    website = verify_old_website()
    config = new_config(website.decode())
    units = {}
    for role in PORTS:
        raw = plain(SYSTEM / unit(role, 'a1640')).read_bytes()
        need(digest(raw) == TEMPLATE_SHA[role], 'Existing web unit differs')
        units[role] = new_unit(raw.decode(), role).encode()
    return config.encode(), units


def preserved_snapshot():
    # Only public routing configuration and the service definition, never env/credentials.
    need(PROVIDER_STATE.is_dir() and not PROVIDER_STATE.is_symlink()
         and PROVIDER_STATE.resolve(strict=True) == PROVIDER_STATE, 'Provider state directory identity differs')
    info = PROVIDER_STATE.stat()
    result = {'apiUnit': file_hash(plain(API_UNIT)), 'routes': [],
              'providerStateDirectory': {'uid': info.st_uid, 'gid': info.st_gid, 'mode': stat.S_IMODE(info.st_mode)}}
    for link in API_LINKS:
        need(link.is_symlink(), 'API route is not the existing symlink')
        target = link.resolve(strict=True)
        need(target.is_relative_to(NGINX), 'API route escaped Nginx configuration')
        result['routes'].append({'link': str(link), 'target': str(target), 'sha256': file_hash(plain(target))})
    return result


def check_preserved(expected):
    need(preserved_snapshot() == expected, 'Existing API configuration changed')
    cmd('/usr/bin/systemctl', 'is-active', '--quiet', 'enhe-trial-api-a1640.service')


def request(port, path, tls=False, domain='www.enhe-tongxin.com', limit=30_000_000):
    connection = (http.client.HTTPSConnection(domain, port, timeout=8, context=ssl.create_default_context())
                  if tls else http.client.HTTPConnection('127.0.0.1', port, timeout=8))
    if tls:
        connection._create_connection = lambda *args, **kwargs: socket.create_connection(('127.0.0.1', port), timeout=8)
    try:
        authority = domain + (':' + str(port) if tls and port != 443 else '')
        connection.request('GET', path, headers={'Host': authority, 'Accept-Encoding': 'identity'})
        response = connection.getresponse()
        body = response.read(limit + 1)
        need(len(body) <= limit, 'HTTP response exceeded expected size')
        return response.status, body
    finally:
        connection.close()


def probe(port, path, status, marker='', tls=False, domain='www.enhe-tongxin.com'):
    try:
        actual, body = request(port, path, tls, domain, 3_000_000)
        return actual == status and (not marker or marker.encode() in body)
    except (OSError, http.client.HTTPException, ValueError):
        return False


def gates(tls=False, new=True):
    u, a = (PORTS['user'][int(new)], PORTS['admin'][int(new)])
    checks = [(u, '/web/login', 200, '登录'), (u, '/visitor', 200, ''),
              (a, '/admin/login', 200, '登录'), (a, '/api/admin/identity/account', 401, ''),
              (a, '/admin/model-providers', 200, '模型供应商'), (a, '/api/admin/model-providers', 401, '')]
    for attempt in range(20):
        failed = [route for port, route, code, marker in checks if not probe(443 if tls else port, route, code, marker, tls)]
        for route, code in (('/health', 200), ('/identity/account', 401)):
            if not probe(14640, route, code):
                failed.append('existing API ' + route)
        if tls:
            for port, route, code in ((8443, '/health', 200), (443, '/health', 404), (443, '/identity/account', 401)):
                if not probe(port, route, code, tls=True, domain='api.enhe-tongxin.com'):
                    failed.append(str(port) + route)
        if not failed:
            return
        if attempt < 19:
            time.sleep(1)
    raise RuntimeError('HTTP verification failed: ' + ','.join(failed))


def safe_relative(value):
    return (isinstance(value, str) and bool(value) and '\\' not in value and ':' not in value
            and '\0' not in value and not value.startswith('/') and posixpath.normpath(value) == value
            and all(part not in ('', '.', '..') for part in value.split('/')))


def manifest_info(raw, role, item):
    need(digest(raw) == item['manifestSha256'].upper(), 'Package manifest identity differs')
    manifest = json.loads(raw)
    app = role + '-web'
    need(manifest['version'] == 1 and manifest['app'] == app and manifest['platform'] == 'linux'
         and manifest['architecture'] == 'x64' and manifest['distDir'] == '.next'
         and manifest['entrypoint'] == f'apps/{app}/server.js', 'Package platform or entrypoint differs')
    files = manifest['files']
    links = manifest['relativeLinks']
    names = [f['path'] for f in files] + [l['path'] for l in links]
    need(len(names) == len(set(names)) and all(safe_relative(p) for p in names)
         and 'package-manifest.json' not in names, 'Invalid manifest paths')
    need(all(isinstance(f['bytes'], int) and 0 <= f['bytes'] <= 300_000_000
             and re.fullmatch('[a-f0-9]{64}', f['sha256']) for f in files), 'Invalid file manifest metadata')
    need(sum(f['bytes'] for f in files) == manifest['totalBytes'] < 400_000_000, 'Invalid package bytes')
    rows = [f"{f['path']}\0{f['bytes']}\0{f['sha256']}" for f in files]
    for link in links:
        need(link['type'] in ('file', 'dir') and isinstance(link['target'], str), 'Invalid symlink manifest')
        rows.append(f"LINK\0{link['path']}\0{link['target']}\0{link['type']}")
    need(digest('\n'.join(sorted(rows)).encode()) == item['treeSha256'].upper(), 'Package tree identity differs')
    need(manifest['entrypoint'] in names and not any('@img+sharp-win32' in p for p in names), 'Package runtime differs')
    package_paths = [p['path'] for p in manifest['sourcePackages']]
    need(any('@img+sharp-linux-x64' in p for p in package_paths)
         and any('@img+sharp-libvips-linux-x64' in p for p in package_paths), 'Linux Sharp package missing')
    font = [f for f in files if 'OPPO Sans 4.0' in f['path'] and f['path'].endswith('.ttf')]
    license_files = [f for f in files if f['path'] == f'apps/{app}/public/fonts/OPPO Sans 4.0 License Notice.txt']
    need(len(font) == 1 and font[0]['sha256'].upper() == FONT_SHA, 'Font identity differs')
    need(len(license_files) == 1 and license_files[0]['sha256'].upper() == LICENSE_SHA, 'Font license identity differs')
    metadata = [f for f in files if f['path'] == f'apps/{app}/.next/required-server-files.json']
    need(len(metadata) == 1 and metadata[0]['sha256'] == manifest['buildMetadataSha256'], 'Build metadata identity differs')
    return manifest


def validate_archive(tar, role, item):
    prefix = role + '/standalone/'
    members = tar.getmembers()
    need(0 < len(members) < 20000, 'Archive member count is invalid')
    names = {m.name for m in members}
    need(len(names) == len(members), 'Duplicate archive entries')
    links = {m.name: m.linkname for m in members if m.issym()}
    directories = {str(p) for name in names for p in PurePosixPath(name).parents}
    for member in members:
        name = member.name
        need(safe_relative(name) and name.startswith(prefix), 'Unsafe archive path')
        need(member.isfile() or member.issym(), 'Special archive member rejected')
        need(not any(str(p) in links for p in PurePosixPath(name).parents), 'Archive member descends through symlink')
        need(not member.mode & 0o7000, 'Privileged file mode rejected')
        if member.issym():
            value = member.linkname
            need(value and not value.startswith('/') and '\\' not in value and ':' not in value and '\0' not in value, 'Unsafe link target')
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), value))
            for _ in range(len(links) + 1):
                need(resolved.startswith(prefix), 'Link target escapes package')
                parts = resolved.split('/')
                alias = next(('/'.join(parts[:i]) for i in range(1, len(parts) + 1) if '/'.join(parts[:i]) in links), None)
                if alias is None:
                    break
                tail = resolved[len(alias):].lstrip('/')
                resolved = posixpath.normpath(posixpath.join(posixpath.dirname(alias), links[alias], tail))
            else:
                raise ValueError('Cyclic archive symlink')
            need(resolved in names or resolved in directories, 'Dangling archive symlink')
    manifest_member = tar.getmember(prefix + 'package-manifest.json')
    need(manifest_member.isfile() and manifest_member.size < 4_000_000, 'Invalid package manifest member')
    with tar.extractfile(manifest_member) as stream:
        manifest = manifest_info(stream.read(), role, item)
    files = {prefix + f['path']: f for f in manifest['files']}
    manifest_links = {prefix + link['path']: link for link in manifest['relativeLinks']}
    need(names == set(files) | set(manifest_links) | {manifest_member.name}, 'Archive inventory differs from manifest')
    # Preserve archive order: random seeks through gzip repeatedly decompress the
    # archive and can turn a minute-scale deployment into an hours-long operation.
    for member in members:
        if member.name not in files:
            continue
        file = files[member.name]
        need(member.isfile() and member.size == file['bytes'], 'Archive file metadata differs')
        with tar.extractfile(member) as stream:
            need(stream_hash(stream) == file['sha256'].upper(), 'Archive file hash differs')
    for name, link in manifest_links.items():
        member = tar.getmember(name)
        need(member.issym() and member.linkname == link['target'], 'Archive symlink differs')
    return manifest


def verify_staged(spec):
    stable_directory(NEW)
    need(file_hash(plain(NEW / 'bin/node')) == NODE_SHA, 'Staged Node differs')
    for role in PORTS:
        root = NEW / role / 'standalone'
        manifest = manifest_info(plain(root / 'package-manifest.json').read_bytes(), role, spec['sites'][role])
        actual_files, actual_links = set(), set()
        for parent, dirs, files in os.walk(root, followlinks=False):
            for name in dirs + files:
                path = Path(parent) / name
                relative = path.relative_to(root).as_posix()
                if path.is_symlink():
                    actual_links.add(relative)
                elif path.is_file():
                    actual_files.add(relative)
                else:
                    need(path.is_dir(), 'Staged special file')
        need(actual_files == {f['path'] for f in manifest['files']} | {'package-manifest.json'}, 'Staged file inventory differs')
        need(actual_links == {l['path'] for l in manifest['relativeLinks']}, 'Staged link inventory differs')
        for file in manifest['files']:
            path = plain(root / file['path'])
            need(path.stat().st_size == file['bytes'] and file_hash(path) == file['sha256'].upper(), 'Staged file differs')
        for link in manifest['relativeLinks']:
            path = root / link['path']
            target = path.resolve(strict=True)
            need(os.readlink(path) == link['target'] and target.is_relative_to(root), 'Staged symlink differs')
            need(target.is_dir() if link['type'] == 'dir' else target.is_file(), 'Staged symlink target type differs')


def asset_gates(spec, tls=False):
    for role in PORTS:
        root = NEW / role / 'standalone'
        manifest = manifest_info(plain(root / 'package-manifest.json').read_bytes(), role, spec['sites'][role])
        for file in manifest['files']:
            relative = file['path']
            if ('OPPO Sans 4.0' in relative and relative.endswith('.ttf')):
                route = '/_next/static/' + relative.split('/.next/static/', 1)[1]
                if role == 'admin':
                    route = '/admin-static' + route
            elif relative == f'apps/{role}-web/public/fonts/OPPO Sans 4.0 License Notice.txt':
                route = '/fonts/OPPO Sans 4.0 License Notice.txt'
            else:
                continue
            code, body = request(443 if tls else PORTS[role][1], quote(route, safe='/'), tls, limit=file['bytes'])
            need(code == 200 and len(body) == file['bytes'] and digest(body) == file['sha256'].upper(), 'HTTP font or license identity differs')


def read_state():
    return json.loads(plain(STATE).read_bytes())


def state(status, seal, preserved=None):
    stable_directory(STATE.parent)
    if preserved is None:
        previous = read_state()
        need(previous['seal'] == seal, 'Receipt seal mismatch')
        preserved = previous['preserved']
    data = {'status': status, 'seal': seal, 'preserved': preserved, 'time': int(time.time())}
    with tempfile.NamedTemporaryFile(mode='w', dir=STATE.parent, delete=False, prefix='.a1641-sites-') as out:
        os.fchmod(out.fileno(), 0o600)
        json.dump(data, out)
        out.flush()
        os.fsync(out.fileno())
    os.replace(out.name, STATE)
    print(json.dumps({'status': status, 'seal': seal, 'time': data['time']}), flush=True)


def select_route(use_new):
    stable_directory(ACTIVE.parent)
    need(ACTIVE.is_symlink(), 'Website route is not a symlink')
    previous = ACTIVE.resolve(strict=True)
    need(previous in (OLD_CONF, NEW_CONF), 'Unknown active website route')
    selected = NEW_CONF if use_new else OLD_CONF
    plain(selected)
    temporary = ACTIVE.with_name('.' + ACTIVE.name + '.a1641-switch')
    need(not os.path.lexists(temporary), 'Another website switch is in progress')
    def switch(target):
        temporary.symlink_to(target)
        os.replace(temporary, ACTIVE)
    changed = previous != selected
    try:
        if changed:
            switch(selected)
        cmd('/usr/sbin/nginx', '-t')
        cmd('/usr/bin/systemctl', 'reload', 'nginx')
    except BaseException:
        if changed:
            switch(previous)
            cmd('/usr/sbin/nginx', '-t')
            cmd('/usr/bin/systemctl', 'reload', 'nginx')
        raise
    finally:
        if temporary.is_symlink() and os.readlink(temporary) in (str(OLD_CONF), str(NEW_CONF)):
            temporary.unlink()


def preflight(spec):
    stable_directory(BASE)
    stable_directory(OLD)
    need(not os.path.lexists(NEW) and not os.path.lexists(STATE), 'Candidate release or state already exists')
    need(ACTIVE.is_symlink() and ACTIVE.resolve(strict=True) == OLD_CONF, 'Existing website route changed')
    need(not os.path.lexists(NEW_CONF.parent), 'Candidate Nginx directory already exists')
    templates()
    need(file_hash(plain(OLD / 'bin/node')) == NODE_SHA, 'Existing Node identity differs')
    preserved = preserved_snapshot()
    check_preserved(preserved)
    for role, (_, port) in PORTS.items():
        cmd('/usr/bin/systemctl', 'is-active', '--quiet', unit(role, 'a1640'))
        need(not os.path.lexists(SYSTEM / unit(role, 'a1641'))
             and not os.path.lexists(SYSTEM / (unit(role, 'a1641') + '.d')), 'Candidate web unit already exists')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', port))
    gates(new=False)
    gates(tls=True, new=False)
    need(shutil.disk_usage(BASE).free > 1_000_000_000 + sum(i['bytes'] for i in spec['sites'].values()), 'Insufficient staging space')
    return preserved


def stage(spec, seal, stream):
    preserved = preflight(spec)
    NEW.mkdir(mode=0o755)
    state('STAGING', seal, preserved)
    spool = NEW / '.incoming'
    spool.mkdir(mode=0o700)
    (NEW / 'bin').mkdir(mode=0o755)
    with plain(OLD / 'bin/node').open('rb') as source, (NEW / 'bin/node').open('xb') as out:
        shutil.copyfileobj(source, out, 2 ** 20)
    (NEW / 'bin/node').chmod(0o755)
    need(file_hash(NEW / 'bin/node') == NODE_SHA, 'Copied Node identity differs')
    for role in PORTS:
        item = spec['sites'][role]
        archive = spool / item['file']
        with archive.open('xb') as out:
            remaining = item['bytes']
            while remaining:
                chunk = stream.read(min(remaining, 2 ** 20))
                need(chunk, 'Unexpected archive EOF')
                out.write(chunk)
                remaining -= len(chunk)
        need(file_hash(archive) == item['sha256'].upper(), 'Archive identity differs')
        with tarfile.open(archive, 'r:gz') as tar:
            validate_archive(tar, role, item)
            for member in tar.getmembers():
                path = NEW / member.name
                path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
                if member.issym():
                    path.symlink_to(member.linkname)
                else:
                    with path.open('xb') as out, tar.extractfile(member) as source:
                        shutil.copyfileobj(source, out, 2 ** 20)
                    path.chmod(0o755 if member.mode & 0o111 else 0o644)
        archive.unlink()
    need(not stream.read(1), 'Trailing archive input')
    spool.rmdir()
    verify_staged(spec)
    check_preserved(preserved)
    state('STAGED', seal)


def activate(spec, seal):
    receipt = read_state()
    need(receipt['status'] == 'STAGED' and receipt['seal'] == seal, 'Stage receipt mismatch')
    check_preserved(receipt['preserved'])
    verify_staged(spec)
    config, units = templates()
    gates(new=False)
    try:
        NEW_CONF.parent.mkdir(mode=0o755)
        fixed_write(NEW_CONF, config)
        for role in PORTS:
            fixed_write(SYSTEM / unit(role, 'a1641'), units[role])
        cmd('/usr/bin/systemctl', 'daemon-reload')
        for role in PORTS:
            cmd('/usr/bin/systemctl', 'start', unit(role, 'a1641'))
            cmd('/usr/bin/systemctl', 'is-active', '--quiet', unit(role, 'a1641'))
        gates()
        asset_gates(spec)
        check_preserved(receipt['preserved'])
        state('PRIVATE_PASS', seal)
        select_route(True)
        gates(tls=True)
        asset_gates(spec, tls=True)
        check_preserved(receipt['preserved'])
        for role in PORTS:
            cmd('/usr/bin/systemctl', 'enable', unit(role, 'a1641'))
            cmd('/usr/bin/systemctl', 'is-enabled', '--quiet', unit(role, 'a1641'))
        state('ACTIVE_VERIFIED', seal)
    except BaseException:
        rollback(spec, seal)
        raise


def rollback(spec, seal):
    receipt = read_state()
    need(receipt['seal'] == seal, 'Rollback seal mismatch')
    # Restoring a known-good website route must not depend on API availability.
    # Check only the previous site identity before the atomic route restoration.
    verify_old_website()
    select_route(False)
    _, units = templates()
    for role in PORTS:
        path = SYSTEM / unit(role, 'a1641')
        if os.path.lexists(path):
            need(plain(path).read_bytes() == units[role], 'Candidate web unit differs')
            cmd('/usr/bin/systemctl', 'disable', '--now', unit(role, 'a1641'))
    state('ROLLED_BACK', seal)
    # Failures here are returned as failures, after the old site is restored and
    # the candidate stopped. The receipt records restoration, not healthy API.
    check_preserved(receipt['preserved'])
    gates(new=False)
    gates(tls=True, new=False)


def dispatch(action, raw, seal):
    need(action in ('preflight', 'stage', 'activate', 'rollback', 'status'), 'Unsupported action')
    need(len(raw) < 6000 and digest(raw) == seal.upper(), 'Invalid release specification identity')
    spec = json.loads(raw)
    need(set(spec) == {'commit', 'productCommit', 'apiChange', 'sites', 'scriptSha256'}, 'Invalid release specification fields')
    need(spec['apiChange'] is False and set(spec['sites']) == set(PORTS), 'Only two websites may be deployed')
    need(all(re.fullmatch('[a-f0-9]{40}', spec[k]) for k in ('commit', 'productCommit'))
         and re.fullmatch('[A-Fa-f0-9]{64}', spec['scriptSha256']), 'Invalid source identity')
    for role in PORTS:
        item = spec['sites'][role]
        need(set(item) == {'file', 'sha256', 'bytes', 'manifestSha256', 'treeSha256'}, 'Invalid archive fields')
        need(item['file'] == role + '.tar.gz' and isinstance(item['bytes'], int)
             and 1_000_000 < item['bytes'] < 300_000_000, 'Invalid archive description')
        need(all(re.fullmatch('[A-Fa-f0-9]{64}', item[k]) for k in ('sha256', 'manifestSha256', 'treeSha256')), 'Invalid archive identity')
    if action == 'status':
        receipt = read_state() if os.path.lexists(STATE) else None
        if receipt:
            need(receipt['seal'] == seal, 'Existing receipt belongs to another deployment')
        print(json.dumps({'status': 'PASS_STATUS', 'seal': seal, 'receipt': receipt,
                          'activeTarget': str(ACTIVE.resolve(strict=True))}), flush=True)
        return
    need(os.geteuid() == 0, 'Requires existing privileged deployment identity')
    if action == 'preflight':
        preflight(spec)
        print(json.dumps({'status': 'PASS_HOST_PREFLIGHT', 'seal': seal}), flush=True)
        return
    import fcntl
    os.umask(0o022)
    stable_directory(LOCK.parent)
    descriptor = os.open(LOCK, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, 'w') as lock:
        info = os.fstat(lock.fileno())
        need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'Invalid deployment lock')
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if action == 'stage':
            stage(spec, seal, sys.stdin.buffer)
        elif action == 'activate':
            activate(spec, seal)
        else:
            rollback(spec, seal)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=('preflight', 'stage', 'activate', 'rollback', 'status'))
    parser.add_argument('spec', type=Path)
    parser.add_argument('seal')
    args = parser.parse_args()
    dispatch(args.action, plain(args.spec).read_bytes(), args.seal)


if __name__ == '__main__':
    main()

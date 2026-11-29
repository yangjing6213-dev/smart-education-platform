"""Resume only the inspected, rolled-back A1.641 website release."""
import hashlib
import json
import time
from urllib.parse import quote


def asset_wait(ns, spec, tls):
    targets = []
    for role in ('user', 'admin'):
        root = ns['NEW'] / role / 'standalone'
        manifest = ns['manifest_info']((root / 'package-manifest.json').read_bytes(), role, spec['sites'][role])
        for item in manifest['files']:
            path = item['path']
            if 'OPPO Sans 4.0' in path and path.endswith('.ttf'):
                url = ('/admin-static' if role == 'admin' else '') + '/_next/static/' + path.split('/.next/static/', 1)[1]
            elif path == f'apps/{role}-web/public/fonts/OPPO Sans 4.0 License Notice.txt':
                url = '/fonts/OPPO Sans 4.0 License Notice.txt'
            else:
                continue
            targets.append((role, quote(url, safe='/'), item))
    ns['need'](len(targets) == 4, 'Expected four fixed assets')
    for attempt in range(15):
        failures = []
        for role, url, item in targets:
            try:
                code, body = ns['request'](443 if tls else ns['PORTS'][role][1], url, tls, limit=item['bytes'])
                matches = len(body) == item['bytes'] and hashlib.sha256(body).hexdigest() == item['sha256']
                if code != 200 or not matches:
                    failures.append({'role': role, 'url': url, 'http': code, 'bytes': len(body), 'hashMatches': matches})
            except (OSError, ValueError) as exc:
                failures.append({'role': role, 'url': url, 'errorType': type(exc).__name__})
        if not failures:
            print(json.dumps({'phase': 'public_assets' if tls else 'private_assets', 'status': 'PASS', 'attempt': attempt + 1}), flush=True)
            return
        print(json.dumps({'phase': 'public_assets' if tls else 'private_assets', 'attempt': attempt + 1, 'failures': failures}), flush=True)
        if attempt < 14:
            time.sleep(1)
    raise RuntimeError('Fixed font/license assets did not become ready')


def run(ns, spec, seal):
    need = ns['need']
    receipt = ns['read_state']()
    need(receipt['status'] == 'ROLLED_BACK' and receipt['seal'] == seal, 'Only inspected rolled-back release may resume')
    need(ns['ACTIVE'].resolve(strict=True) == ns['OLD_CONF'], 'Old website is not active')
    ns['check_preserved'](receipt['preserved'])
    ns['verify_staged'](spec)
    config, units = ns['templates']()
    need(ns['plain'](ns['NEW_CONF']).read_bytes() == config, 'Candidate Nginx config changed')
    for role in ('user', 'admin'):
        need(ns['plain'](ns['SYSTEM'] / ns['unit'](role, 'a1641')).read_bytes() == units[role], 'Candidate web unit changed')
    ns['gates'](new=False)
    try:
        for role in ('user', 'admin'):
            ns['cmd']('/usr/bin/systemctl', 'start', ns['unit'](role, 'a1641'))
        ns['gates']()
        asset_wait(ns, spec, False)
        ns['check_preserved'](receipt['preserved'])
        ns['state']('PRIVATE_PASS', seal)
        ns['select_route'](True)
        ns['gates'](tls=True)
        asset_wait(ns, spec, True)
        ns['check_preserved'](receipt['preserved'])
        for role in ('user', 'admin'):
            ns['cmd']('/usr/bin/systemctl', 'enable', ns['unit'](role, 'a1641'))
            ns['cmd']('/usr/bin/systemctl', 'is-enabled', '--quiet', ns['unit'](role, 'a1641'))
        ns['state']('ACTIVE_VERIFIED', seal)
    except BaseException:
        ns['rollback'](spec, seal)
        raise

"""Local synthetic tests; no SSH, system services or external HTTP."""
import hashlib
import importlib.util
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
MODULE = HERE / 'site_cutover.py'
if MODULE.exists():
    spec = importlib.util.spec_from_file_location('cutover', MODULE)
    cutover = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cutover)
else:
    cutover = None


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fixture(extra=None, corrupt=False):
    contents = {
        'apps/user-web/server.js': b'console.log("synthetic")',
        'apps/user-web/.next/required-server-files.json': b'{"config":{"assetPrefix":""}}',
        'apps/user-web/.next/static/media/OPPO Sans 4.0.test.ttf': b'font',
        'apps/user-web/public/fonts/OPPO Sans 4.0 License Notice.txt': b'license',
        'node_modules/package/index.js': b'export default 1',
    }
    files = [{'path': p, 'bytes': len(b), 'sha256': sha(b)} for p, b in contents.items()]
    links = [{'path': 'apps/user-web/node_modules/package', 'target': '../../../node_modules/package', 'type': 'dir'}]
    manifest = {'version': 1, 'app': 'user-web', 'platform': 'linux', 'architecture': 'x64',
                'distDir': '.next', 'entrypoint': 'apps/user-web/server.js', 'files': files,
                'relativeLinks': links, 'totalBytes': sum(len(b) for b in contents.values()),
                'buildMetadataSha256': sha(contents['apps/user-web/.next/required-server-files.json']),
                'sourcePackages': [{'path': '@img+sharp-linux-x64'}, {'path': '@img+sharp-libvips-linux-x64'}]}
    raw = json.dumps(manifest).encode()
    rows = [f"{f['path']}\0{f['bytes']}\0{f['sha256']}" for f in files]
    rows += [f"LINK\0{l['path']}\0{l['target']}\0{l['type']}" for l in links]
    item = {'manifestSha256': sha(raw).upper(), 'treeSha256': sha('\n'.join(sorted(rows)).encode()).upper()}
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w:gz') as tar:
        for p, b in {'package-manifest.json': raw, **contents}.items():
            m = tarfile.TarInfo('user/standalone/' + p)
            if corrupt and p.endswith('server.js'):
                b = b'corrupt'
            m.size = len(b)
            tar.addfile(m, io.BytesIO(b))
        for link in links:
            m = tarfile.TarInfo('user/standalone/' + link['path'])
            m.type = tarfile.SYMTYPE
            m.linkname = link['target']
            tar.addfile(m)
        if extra:
            m = tarfile.TarInfo(extra[0])
            m.type = extra[1]
            m.linkname = extra[2] if len(extra) > 2 else ''
            tar.addfile(m, io.BytesIO(b''))
    buf.seek(0)
    return buf, item


class ReceiverTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(cutover, 'web-only receiver is not implemented')

    def validate(self, buf, item):
        with patch.object(cutover, 'FONT_SHA', sha(b'font').upper()), patch.object(cutover, 'LICENSE_SHA', sha(b'license').upper()):
            with tarfile.open(fileobj=buf, mode='r:gz') as tar:
                return cutover.validate_archive(tar, 'user', item)

    def test_valid_linux_manifest_and_relative_link(self):
        manifest = self.validate(*fixture())
        self.assertEqual(manifest['app'], 'user-web')

    def test_rejects_traversal_duplicate_special_and_link_escape(self):
        cases = [('../outside', tarfile.REGTYPE), ('/tmp/outside', tarfile.REGTYPE),
                 ('user/standalone/a/../outside', tarfile.REGTYPE),
                 ('user/standalone/package-manifest.json', tarfile.REGTYPE),
                 ('user/standalone/hard', tarfile.LNKTYPE, 'user/standalone/package-manifest.json'),
                 ('user/standalone/dev', tarfile.CHRTYPE),
                 ('user/standalone/link', tarfile.SYMTYPE, '/etc/passwd'),
                 ('user/standalone/link', tarfile.SYMTYPE, '../../../etc/passwd'),
                 ('user/standalone/apps/user-web/node_modules/package/evil', tarfile.REGTYPE),
                 ('user/standalone/C:\\evil', tarfile.REGTYPE)]
        for case in cases:
            with self.subTest(case=case), self.assertRaises(ValueError):
                self.validate(*fixture(extra=case))

    def test_rejects_corrupt_file_and_wrong_manifest_identity(self):
        with self.assertRaises(ValueError):
            self.validate(*fixture(corrupt=True))
        buf, item = fixture()
        item['manifestSha256'] = '0' * 64
        with self.assertRaises(ValueError):
            self.validate(buf, item)

    def test_unit_preserves_existing_provider_and_sandbox_configuration(self):
        original = ('[Service]\nDynamicUser=yes\nNoNewPrivileges=yes\n'
                    'StateDirectory=enhe-model-providers\nLoadCredential=model-provider-key:/existing/credential\n'
                    f'WorkingDirectory={cutover.OLD}/admin/standalone/apps/admin-web\n'
                    f'ExecStart=/usr/bin/env PORT=18242 {cutover.OLD}/bin/node server.js\n'
                    '[Install]\nWantedBy=multi-user.target\n')
        updated = cutover.new_unit(original, 'admin')
        expected = original.replace(str(cutover.OLD), str(cutover.NEW)).replace('PORT=18242', 'PORT=18252')
        expected = expected.replace('[Service]\n', '[Service]\nUser=enhe-trial-admin-web-a1640\nGroup=enhe-trial-admin-web-a1640\n')
        self.assertEqual(updated, expected)
        self.assertEqual(updated.count('User=enhe-trial-admin-web-a1640'), 1)
        self.assertEqual(updated.count('Group=enhe-trial-admin-web-a1640'), 1)
        with self.assertRaises(ValueError):
            cutover.new_unit(original, 'api')

    def test_new_config_exposes_font_license_and_preserves_existing_route_policy(self):
        self.assertTrue(hasattr(cutover, 'new_config'), 'Exact website-only config transform is missing')
        original = ('location ~ ^/(?:web|visitor|api-local)(?:/|$) {\n'
                    + 'proxy_pass http://127.0.0.1:18241;\n' * 4
                    + 'proxy_pass http://127.0.0.1:18242;\n' * 6
                    + '}\nlocation / {return 404;}\n')
        updated = cutover.new_config(original)
        self.assertIn('^/(?:web|visitor|api-local|fonts)(?:/|$)', updated)
        self.assertIn('location / {return 404;}', updated)
        self.assertEqual(updated.count('18251;'), 4)
        self.assertEqual(updated.count('18252;'), 6)

    def test_private_admin_asset_requests_include_next_asset_prefix(self):
        manifest = {'files': [{'path': 'apps/admin-web/.next/static/media/OPPO Sans 4.0.test.ttf',
                               'bytes': 4, 'sha256': sha(b'font')}]}
        calls = []
        with patch.object(cutover, 'PORTS', {'admin': (18242, 18252)}), \
             patch.object(cutover, 'plain') as plain, \
             patch.object(cutover, 'manifest_info', return_value=manifest), \
             patch.object(cutover, 'request', side_effect=lambda *a, **k: (calls.append(a) or (200, b'font'))):
            plain.return_value.read_bytes.return_value = b'{}'
            cutover.asset_gates({'sites': {'admin': {}}})
        self.assertEqual(calls[0][1], '/admin-static/_next/static/media/OPPO%20Sans%204.0.test.ttf')

    def test_public_failure_rolls_back_only_web(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            conf = root / 'nginx' / 'website.conf'
            system = root / 'units'
            system.mkdir()
            calls = []
            receipt = {'status': 'STAGED', 'seal': 'seal', 'preserved': {}}
            def gate(*args, **kwargs):
                if kwargs.get('tls') and kwargs.get('new', True):
                    raise RuntimeError('synthetic public failure')
            with patch.multiple(cutover, NEW_CONF=conf, SYSTEM=system), \
                 patch.object(cutover, 'read_state', return_value=receipt), \
                 patch.object(cutover, 'check_preserved'), patch.object(cutover, 'verify_staged'), \
                 patch.object(cutover, 'templates', return_value=(b'nginx', {'user': b'user', 'admin': b'admin'})), \
                 patch.object(cutover, 'fixed_write'), patch.object(cutover, 'stable_directory'), \
                 patch.object(cutover, 'gates', side_effect=gate), patch.object(cutover, 'asset_gates'), \
                 patch.object(cutover, 'state'), patch.object(cutover, 'select_route'), \
                 patch.object(cutover, 'cmd', side_effect=lambda *a: calls.append(a)), \
                 patch.object(cutover, 'rollback') as rollback:
                with self.assertRaisesRegex(RuntimeError, 'synthetic public failure'):
                    cutover.activate({'sites': {}}, 'seal')
                rollback.assert_called_once_with({'sites': {}}, 'seal')
            self.assertTrue(any('start' in call for call in calls))
            self.assertFalse(any('api' in ' '.join(call) for call in calls))

    def test_rollback_restores_route_before_stopping_candidate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            system = root / 'units'
            system.mkdir()
            for role in ('user', 'admin'):
                (system / cutover.unit(role, 'a1641')).write_bytes(role.encode())
            calls = []
            with patch.object(cutover, 'SYSTEM', system), \
                 patch.object(cutover, 'read_state', return_value={'status': 'PRIVATE_PASS', 'seal': 'seal', 'preserved': {}}), \
                 patch.object(cutover, 'templates', return_value=(b'nginx', {'user': b'user', 'admin': b'admin'})), \
                 patch.object(cutover, 'check_preserved'), patch.object(cutover, 'gates'), \
                 patch.object(cutover, 'state'), patch.object(cutover, 'plain', side_effect=lambda p: p), \
                 patch.object(cutover, 'verify_old_website'), \
                 patch.object(cutover, 'select_route', side_effect=lambda value: calls.append(('route', value))), \
                 patch.object(cutover, 'cmd', side_effect=lambda *a: calls.append(a)):
                cutover.rollback({}, 'seal')
            self.assertEqual(calls[0], ('route', False))
            self.assertEqual(len([c for c in calls if 'disable' in c]), 2)
            self.assertFalse(any('api' in ' '.join(map(str, c)) for c in calls))

    def test_api_failure_does_not_prevent_website_rollback(self):
        self.assertTrue(hasattr(cutover, 'verify_old_website'), 'Rollback needs an independent old website identity check')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            calls = []
            with patch.object(cutover, 'SYSTEM', root), \
                 patch.object(cutover, 'read_state', return_value={'status': 'PRIVATE_PASS', 'seal': 'seal', 'preserved': {}}), \
                 patch.object(cutover, 'verify_old_website'), \
                 patch.object(cutover, 'templates', return_value=(b'nginx', {'user': b'user', 'admin': b'admin'})), \
                 patch.object(cutover, 'select_route', side_effect=lambda value: calls.append(('route', value))), \
                 patch.object(cutover, 'state', side_effect=lambda *a: calls.append(('state', *a))), \
                 patch.object(cutover, 'check_preserved', side_effect=RuntimeError('synthetic API health failure')), \
                 patch.object(cutover, 'gates'):
                with self.assertRaisesRegex(RuntimeError, 'synthetic API health failure'):
                    cutover.rollback({}, 'seal')
            self.assertEqual(calls[0], ('route', False))
            self.assertEqual(calls[1], ('state', 'ROLLED_BACK', 'seal'))

    def test_provider_state_directory_metadata_drift_is_rejected(self):
        self.assertTrue(hasattr(cutover, 'PROVIDER_STATE'), 'Provider state directory metadata protection missing')
        with patch.object(cutover, 'preserved_snapshot', return_value={'providerStateDirectory': {'uid': 100, 'gid': 100, 'mode': 448}}), \
             patch.object(cutover, 'cmd') as command:
            with self.assertRaises(ValueError):
                cutover.check_preserved({'providerStateDirectory': {'uid': 101, 'gid': 100, 'mode': 448}})
            command.assert_not_called()

    def test_nginx_validation_failure_restores_previous_symlink(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            old, new, active = root / 'old.conf', root / 'new.conf', root / 'active.conf'
            old.write_text('old website')
            new.write_text('new website')
            try:
                active.symlink_to(old)
            except OSError as exc:
                self.skipTest('Local OS does not permit synthetic symlinks: ' + str(exc.winerror))
            calls = []
            def command(*args):
                calls.append(args)
                if len(calls) == 1:
                    raise ValueError('synthetic nginx validation failure')
            with patch.multiple(cutover, ACTIVE=active, OLD_CONF=old, NEW_CONF=new), \
                 patch.object(cutover, 'stable_directory'), patch.object(cutover, 'cmd', side_effect=command):
                with self.assertRaisesRegex(ValueError, 'synthetic nginx validation failure'):
                    cutover.select_route(True)
            self.assertEqual(active.resolve(), old)
            self.assertEqual(calls[-1], ('/usr/bin/systemctl', 'reload', 'nginx'))
            self.assertFalse((root / '.active.conf.a1641-switch').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)

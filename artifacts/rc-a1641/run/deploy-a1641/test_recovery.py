import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('recovery', Path(__file__).with_name('recovery.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RecoveryTests(unittest.TestCase):
    def test_requires_rolled_back_receipt_before_any_action(self):
        def need(value, message):
            if not value:
                raise ValueError(message)
        with self.assertRaisesRegex(ValueError, 'Only inspected'):
            module.run({'need': need, 'read_state': lambda: {'status': 'ACTIVE_VERIFIED', 'seal': 'same'}}, {}, 'same')

    def test_waits_for_exact_assets_and_rejects_persistent_failure(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for role in ('user', 'admin'):
                directory = root / role / 'standalone'
                directory.mkdir(parents=True)
                (directory / 'package-manifest.json').write_text('{}')
            def manifest(raw, role, item):
                return {'files': [{'path': p, 'bytes': 2, 'sha256': hashlib.sha256(b'ok').hexdigest()} for p in [f'apps/{role}-web/.next/static/media/OPPO Sans 4.0.test.ttf', f'apps/{role}-web/public/fonts/OPPO Sans 4.0 License Notice.txt']]}
            attempts = []
            def request(*args, **kwargs):
                attempts.append(args)
                return (404, b'') if len(attempts) <= 4 else (200, b'ok')
            ns = {'NEW': root, 'manifest_info': manifest, 'need': self.assertTrue, 'request': request}
            with patch.object(module.time, 'sleep'), patch('builtins.print'):
                module.asset_wait(ns, {'sites': {'user': {}, 'admin': {}}}, True)
                self.assertEqual(len(attempts), 8)
                ns['request'] = lambda *a, **k: (200, b'no')
                with self.assertRaisesRegex(RuntimeError, 'did not become ready'):
                    module.asset_wait(ns, {'sites': {'user': {}, 'admin': {}}}, True)


if __name__ == '__main__':
    unittest.main(verbosity=2)

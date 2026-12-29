#!/usr/bin/env python3
"""Deterministic fixtures for Android native library release verification."""
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('verify_native', Path(__file__).with_name('verify-native-page-size.py'))
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)


def elf(abi='arm64-v8a', alignment=16384, vaddr=0, kind=1, size=4096):
    eh = verify.ELF_HEADER
    ph = verify.PROGRAM_HEADER
    ident = b'\x7fELF\x02\x01\x01' + b'\0' * 9
    header = eh.pack(ident, 3, verify.MACHINES[abi], 1, 0, eh.size, 0, 0, eh.size, ph.size, 1, 0, 0, 0)
    table = ph.pack(kind, 5, 0, vaddr, 0, size, size, alignment)
    return (header + table).ljust(size, b'\0')


class NativePageSize(unittest.TestCase):
    def test_both_supported_abis(self):
        for abi in verify.MACHINES:
            for align in (16384, 65536):
                data = elf(abi, align)
                self.assertEqual(verify.check_elf(io.BytesIO(data), len(data), abi), 1)

    def test_unaligned_or_malformed_segments(self):
        for data in (elf(alignment=4096), elf(alignment=20000), elf(vaddr=4096), elf(kind=2)):
            with self.assertRaises(ValueError):
                verify.check_elf(io.BytesIO(data), len(data), 'arm64-v8a')

    def test_wrong_abi_truncation_and_not_elf(self):
        for data in (elf('x86_64'), elf()[:70], b'not an ELF'):
            with self.assertRaises(ValueError):
                verify.check_elf(io.BytesIO(data), len(data), 'arm64-v8a')

    def test_packaged_dependency_not_just_first_library(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / 'sample.apk'
            with zipfile.ZipFile(path, 'w') as apk:
                apk.writestr('lib/arm64-v8a/liba.so', elf())
                apk.writestr('lib/x86_64/libb.so', elf('x86_64'))
            evidence, counts = verify.inspect_apk(path)
            self.assertEqual(len(evidence), 2)
            self.assertEqual(counts, {'arm64-v8a': 1, 'x86_64': 1})
            with zipfile.ZipFile(path, 'a') as apk:
                apk.writestr('lib/arm64-v8a/libbad.so', elf(alignment=4096))
            with self.assertRaisesRegex(ValueError, 'libbad.so'):
                verify.inspect_apk(path)

    def test_bundle_checks_all_modules(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / 'sample.aab'
            with zipfile.ZipFile(path, 'w') as archive:
                archive.writestr('base/lib/arm64-v8a/liba.so', elf())
                archive.writestr('base/lib/x86_64/libb.so', elf('x86_64'))
            self.assertEqual(len(verify.inspect_archive(path, bundle=True)[0]), 2)
            with zipfile.ZipFile(path, 'a') as archive:
                archive.writestr('feature/lib/x86_64/libbad.so', elf('x86_64', alignment=4096))
            with self.assertRaisesRegex(ValueError, 'feature/lib/x86_64/libbad.so'):
                verify.inspect_archive(path, bundle=True)

    def test_missing_abi_or_unexpected_native_path(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / 'sample.apk'
            with zipfile.ZipFile(path, 'w') as apk:
                apk.writestr('lib/arm64-v8a/liba.so', elf())
            with self.assertRaisesRegex(ValueError, 'missing native libraries'):
                verify.inspect_apk(path)
            with zipfile.ZipFile(path, 'a') as apk:
                apk.writestr('lib/armeabi-v7a/invalid.so', elf())
            with self.assertRaisesRegex(ValueError, 'unexpected ABI'):
                verify.inspect_apk(path)


if __name__ == '__main__':
    unittest.main()

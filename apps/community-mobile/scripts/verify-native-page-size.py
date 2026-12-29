#!/usr/bin/env python3
"""Verify 64-bit Android APK/AAB ELF load segments for 16 KiB compatibility.

This checks the libraries actually packaged by the resolved dependencies, not the
NDK version or package-lock alone. Run Android SDK zipalign separately for the
APK's uncompressed ZIP entry alignment. This is not a device-runtime test.
"""
import argparse
import re
import struct
import zipfile

PAGE_SIZE = 16 * 1024
MACHINES = {'arm64-v8a': 183, 'x86_64': 62}
ELF_HEADER = struct.Struct('<16sHHIQQQIHHHHHH')
PROGRAM_HEADER = struct.Struct('<IIQQQQQQ')
LIBRARY_PATH = re.compile(r'^lib/([^/]+)/([^/]+\.so)$')
BUNDLE_LIBRARY_PATH = re.compile(r'^[^/]+/lib/([^/]+)/([^/]+\.so)$')


def check_elf(stream, size, abi):
    header = stream.read(ELF_HEADER.size)
    if len(header) != ELF_HEADER.size:
        raise ValueError('truncated ELF header')
    ident, etype, machine, version, _, phoff, _, _, ehsize, phentsize, phnum, _, _, _ = ELF_HEADER.unpack(header)
    if (ident[:7] != b'\x7fELF\x02\x01\x01' or etype != 3 or version != 1
            or machine != MACHINES[abi] or ehsize != ELF_HEADER.size):
        raise ValueError('expected a matching 64-bit little-endian ELF shared library')
    if not (0 < phnum < 1024 and phentsize == PROGRAM_HEADER.size and ELF_HEADER.size <= phoff
            and phoff + phnum * phentsize <= size):
        raise ValueError('invalid ELF program-header table')
    stream.seek(phoff)
    loads = 0
    for _ in range(phnum):
        entry = stream.read(phentsize)
        if len(entry) != phentsize:
            raise ValueError('truncated ELF program header')
        kind, _, offset, vaddr, _, filesize, memsize, alignment = PROGRAM_HEADER.unpack(entry)
        if kind != 1:  # PT_LOAD
            continue
        loads += 1
        if filesize > memsize or offset + filesize > size:
            raise ValueError('load segment exceeds ELF file bounds')
        if (alignment < PAGE_SIZE or alignment & (alignment - 1)
                or offset % alignment != vaddr % alignment):
            raise ValueError(f'PT_LOAD alignment 0x{alignment:x} or offset/address incongruence does not support 16 KiB')
    if not loads:
        raise ValueError('no ELF load segments')
    return loads


def inspect_archive(path, *, bundle=False):
    seen = set()
    counts = dict.fromkeys(MACHINES, 0)
    evidence = []
    with zipfile.ZipFile(path) as apk:
        for item in apk.infolist():
            match = (BUNDLE_LIBRARY_PATH if bundle else LIBRARY_PATH).fullmatch(item.filename)
            if not match:
                if (re.match(r'^[^/]+/lib/' if bundle else r'^lib/', item.filename)
                        and item.filename.endswith('.so')):
                    raise ValueError(f'unexpected native library path: {item.filename}')
                continue
            if item.filename in seen:
                raise ValueError(f'duplicate native library: {item.filename}')
            seen.add(item.filename)
            abi = match.group(1)
            if abi not in MACHINES:
                raise ValueError(f'unexpected ABI {abi}; the pilot accepts the two declared 64-bit ABIs only')
            try:
                with apk.open(item) as lib:
                    loads = check_elf(lib, item.file_size, abi)
            except ValueError as error:
                raise ValueError(f'{item.filename}: {error}') from error
            counts[abi] += 1
            evidence.append(f'{item.filename}: {loads} aligned PT_LOAD segments')
    if not all(counts.values()):
        raise ValueError(f'missing native libraries for a declared ABI: {counts}')
    return evidence, counts


def inspect_apk(path):
    return inspect_archive(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive')
    parser.add_argument('--bundle', action='store_true', help='inspect every packaged AAB module')
    args = parser.parse_args()
    try:
        evidence, counts = inspect_archive(args.archive, bundle=args.bundle)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        parser.exit(1, f'16 KiB ELF verification failed: {error}\n')
    print('\n'.join(evidence))
    print(f'ELF checks passed: {counts}; Android SDK zipalign and device testing remain separate.')


if __name__ == '__main__':
    main()

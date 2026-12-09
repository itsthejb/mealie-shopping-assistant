#!/usr/bin/env python3
import json
import sys
import zipfile
from pathlib import Path


EXTENSION_ROOT = Path(__file__).resolve().parent.parent
RUNTIME_FILES = ("manifest.json", "background.js", "panel.html", "panel.css")
RUNTIME_DIRECTORIES = ("src", "icons")


def runtime_files():
    files = [EXTENSION_ROOT / name for name in RUNTIME_FILES]
    for directory in RUNTIME_DIRECTORIES:
        files.extend(path for path in (EXTENSION_ROOT / directory).rglob("*") if path.is_file())
    return sorted(files, key=lambda path: path.relative_to(EXTENSION_ROOT).as_posix())


def create_archive(destination):
    files = runtime_files()
    expected_names = {path.relative_to(EXTENSION_ROOT).as_posix() for path in files}
    if "manifest.json" not in expected_names:
        raise RuntimeError("manifest.json must be included at the archive root")

    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(path, path.relative_to(EXTENSION_ROOT).as_posix())

    with zipfile.ZipFile(destination) as archive:
        actual_names = set(archive.namelist())
    if actual_names != expected_names:
        raise RuntimeError(
            f"Unexpected archive contents; missing={sorted(expected_names - actual_names)}, "
            f"extra={sorted(actual_names - expected_names)}"
        )
    return sorted(actual_names)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: package-release.py <output.zip>", file=sys.stderr)
        sys.exit(2)
    print(json.dumps(create_archive(sys.argv[1])))

#!/usr/bin/env python3

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import sys

ROOT = Path(__file__).resolve().parents[1]
PACKAGE_PATHS = (Path("app"), Path("public"))
PACKAGE_FILES = (Path("README.md"), Path("VERSION"))


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/package-release.py OUTPUT.zip")

    output = Path(sys.argv[1]).resolve()
    files = [ROOT / file for file in PACKAGE_FILES]
    for folder in PACKAGE_PATHS:
        files.extend(path for path in (ROOT / folder).rglob("*") if path.is_file())
    if any(not path.is_file() for path in files):
        raise SystemExit("A required web app package file is missing.")

    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for path in sorted(files):
            archive.write(path, path.relative_to(ROOT).as_posix())

    with ZipFile(output) as archive:
        names = set(archive.namelist())
        required = {
            "VERSION",
            "README.md",
            "app/bootstrap.php",
            "app/MealieClient.php",
            "public/index.php",
            "public/api.php",
            "public/manifest.webmanifest",
            "public/sw.js",
            "public/assets/app.css",
            "public/assets/app.js",
        }
        if not required.issubset(names) or any(name.startswith(("extension/", "ios/")) for name in names):
            raise SystemExit("The release ZIP is incomplete or contains a retired client.")


if __name__ == "__main__":
    main()

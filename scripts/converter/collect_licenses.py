"""Copies the licence files of everything bundled into the PDF to Word helper.

Usage (with the build venv's Python, so it sees the installed packages):
    python -I collect_licenses.py --requirements <requirements.txt>
        --agpl-text <AGPL-3.0 text> --out <dist>/converter/licenses

For each `name==version` in requirements.txt it checks the installed version,
reads the licence from the package's METADATA and copies its licence files
(dist-info/licenses/*, or LICENSE*/COPYING*/NOTICE*/AUTHORS* in dist-info)
to <out>/<name>/. Packages under the AGPL that ship no full licence text get
a copy of it. Python itself and PyInstaller's bootloader are added too. The
list goes to <out>/licenses.json:
    [{"name", "version", "license", "files": [paths under <out>]}]
Fails (exit 1) when a package is missing, has another version or ships no
licence file.
"""

import argparse
import importlib.metadata
import json
import os
import platform
import re
import shutil
import sys

LICENCE_NAME = re.compile(r"^(LICEN[CS]E|COPYING|NOTICE|AUTHORS)", re.IGNORECASE)
AGPL_TITLE = "GNU AFFERO GENERAL PUBLIC LICENSE"


def normalize(name):
    """PEP 503 name: lower case, runs of -_. as one -."""
    return re.sub(r"[-_.]+", "-", name).lower()


def parse_requirements(path):
    """The (name, version) pairs of the `name==version` lines."""
    pins = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.split("#", 1)[0].strip()
            if not line:
                continue
            match = re.match(r"^([A-Za-z0-9][A-Za-z0-9._-]*)==([^\s;]+)", line)
            if not match:
                raise ValueError(f"not a pinned requirement: {line}")
            pins.append((match.group(1), match.group(2)))
    return pins


def licence_of(metadata):
    """The licence as the package states it: License-Expression, else License, else its classifiers."""
    expression = metadata.get("License-Expression")
    if expression:
        return expression.strip()
    text = metadata.get("License")
    if text and text.strip() and text.strip().upper() != "UNKNOWN":
        return text.strip().splitlines()[0]
    classifiers = [c.split("::")[-1].strip() for c in metadata.get_all("Classifier") or [] if c.startswith("License ::")]
    return " AND ".join(classifiers)


def licence_files(dist):
    """(source path, path under the package's folder) for each licence file of `dist`."""
    found = []
    for entry in dist.files or []:
        parts = entry.parts
        if len(parts) < 2 or not parts[0].endswith(".dist-info"):
            continue
        if parts[1] == "licenses" and len(parts) > 2:
            relative = os.path.join(*parts[2:])
        elif len(parts) == 2 and LICENCE_NAME.match(parts[1]):
            relative = parts[1]
        else:
            continue
        found.append((str(dist.locate_file(entry)), relative))
    return found


def copy_into(out, folder, files):
    copied = []
    for source, relative in files:
        target = os.path.join(out, folder, relative)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.copyfile(source, target)
        copied.append(os.path.join(folder, relative).replace(os.sep, "/"))
    return copied


def has_agpl_text(out, copied):
    for relative in copied:
        with open(os.path.join(out, relative), encoding="utf-8", errors="replace") as f:
            if AGPL_TITLE in f.read():
                return True
    return False


def collect(requirements, agpl_text, out):
    os.makedirs(out, exist_ok=True)
    entries = []
    for name, version in parse_requirements(requirements):
        try:
            dist = importlib.metadata.distribution(name)
        except importlib.metadata.PackageNotFoundError:
            raise SystemExit(f"collect_licenses: {name} is not installed")
        if dist.version != version:
            raise SystemExit(f"collect_licenses: {name} is {dist.version}, requirements pin {version}")
        folder = normalize(name)
        licence = licence_of(dist.metadata)
        copied = copy_into(out, folder, licence_files(dist))
        if not copied:
            raise SystemExit(f"collect_licenses: {name} {version} ships no licence file")
        if "AFFERO" in licence.upper() and not has_agpl_text(out, copied):
            copied += copy_into(out, folder, [(agpl_text, "AGPL-3.0.txt")])
        entries.append({"name": folder, "version": version, "license": licence, "files": copied})

    python_licence = os.path.join(sys.base_prefix, "LICENSE.txt")
    entries.append(
        {
            "name": "python",
            "version": platform.python_version(),
            "license": "PSF-2.0",
            "files": copy_into(out, "python", [(python_licence, "LICENSE.txt")]),
        }
    )
    pyinstaller = importlib.metadata.distribution("pyinstaller")
    entries.append(
        {
            "name": "pyinstaller-bootloader",
            "version": pyinstaller.version,
            "license": "GPL-2.0-or-later WITH Bootloader-exception",
            "files": copy_into(out, "pyinstaller-bootloader", licence_files(pyinstaller)),
        }
    )
    with open(os.path.join(out, "licenses.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(entries, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return entries


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--requirements", required=True)
    parser.add_argument("--agpl-text", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    entries = collect(args.requirements, args.agpl_text, args.out)
    print(f"collect_licenses: {len(entries)} components")


if __name__ == "__main__":
    main()

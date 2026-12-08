"""The PDF to Word helper: converts one PDF into a .docx with pdf2docx.

Usage:
    converter --in <pdf> --out <docx>
    converter --self-check

The app runs it hidden, without a shell, on files in its own job folder.
It never uses the network. Stdout carries only the protocol (protocol.py);
everything else, pdf2docx's log included, goes to stderr. The .docx is
written to <out>.part and moved onto <out> only on success; an <out> that
exists already is refused. Pages pdf2docx had to leave out are named in the
"done" line ("skipped"). If the protocol stream breaks, the run stops.

Exit codes: 0 done, 1 other failure, 2 encrypted, 3 unreadable input.
"""

import os
import sys
import traceback

if not getattr(sys, "frozen", False):
    # `python -I main.py` leaves the script's folder off sys.path; added last,
    # it cannot shadow the standard library.
    sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from protocol import ProgressHandler, ProtocolBroken, open_protocol, write_line

EXIT_DONE = 0
EXIT_FAILED = 1
EXIT_ENCRYPTED = 2
EXIT_UNREADABLE = 3


def parse_args(argv):
    """Returns ("self-check", None, None), ("convert", in, out) or None for anything else."""
    if argv == ["--self-check"]:
        return ("self-check", None, None)
    if len(argv) != 4:
        return None
    options = {}
    for name, value in (argv[0:2], argv[2:4]):
        if name not in ("--in", "--out") or name in options or value == "":
            return None
        options[name] = value
    return ("convert", options["--in"], options["--out"])


def self_check(out):
    """Loads every native part the conversion needs and reports the versions."""
    import importlib.metadata
    import platform

    import cv2
    import docx
    import numpy
    import pdf2docx  # noqa: F401  (its import checks the PyMuPDF version)
    import pymupdf

    # The build deletes OpenCV's FFmpeg DLL; the image functions must still work.
    gray = cv2.cvtColor(numpy.zeros((2, 2, 3), dtype=numpy.uint8), cv2.COLOR_BGR2GRAY)
    if gray.shape != (2, 2):
        raise RuntimeError("cv2 does not work")
    write_line(
        out,
        {
            "type": "ok",
            "versions": {
                "python": platform.python_version(),
                "pdf2docx": importlib.metadata.version("pdf2docx"),
                "pymupdf": pymupdf.VersionBind,
                "mupdf": pymupdf.VersionFitz,
                "cv2": cv2.__version__,
                "docx": docx.__version__,
            },
        },
    )
    return EXIT_DONE


def is_encrypted(document):
    """True for any encrypted PDF, also one that opens without a password.

    `needs_pass` covers a user password only. An owner password alone (the
    file opens, but has restrictions) leaves it False; PyMuPDF 1.28.2 then
    names the encryption in `metadata["encryption"]`, and the trailer has an
    /Encrypt entry. Any of the three refuses the file: the app never converts
    an encrypted document.
    """
    if document.needs_pass:
        return True
    if (document.metadata or {}).get("encryption"):
        return True
    kind, _value = document.xref_get_key(-1, "Encrypt")
    return kind != "null"


def readable_pdf(path):
    """Returns "ok", "encrypted" or "corrupt" for the file at `path`."""
    import pymupdf

    try:
        document = pymupdf.open(path, filetype="pdf")
    except Exception:
        return "corrupt"
    try:
        if is_encrypted(document):
            return "encrypted"
        if not document.is_pdf or document.page_count < 1:
            return "corrupt"
        return "ok"
    finally:
        document.close()


def remove_part(part):
    try:
        os.remove(part)
    except FileNotFoundError:
        pass
    except OSError:
        traceback.print_exc(file=sys.stderr)


def convert(out, source, target):
    # pdf2docx writes to <out>.part, which goes onto --out only when all went
    # well. Neither may be there already: the helper never overwrites a file.
    part = target + ".part"
    if os.path.lexists(target) or os.path.lexists(part):
        print("converter: --out (or its .part file) exists already", file=sys.stderr)
        write_line(out, {"type": "error", "code": "failed"})
        return EXIT_FAILED

    state = readable_pdf(source)
    if state == "encrypted":
        write_line(out, {"type": "error", "code": "encrypted"})
        return EXIT_ENCRYPTED
    if state == "corrupt":
        write_line(out, {"type": "error", "code": "corrupt"})
        return EXIT_UNREADABLE

    import logging

    from pdf2docx import Converter

    # pdf2docx logs to the root logger (its basicConfig handler writes to stderr).
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    progress = ProgressHandler(lambda message: write_line(out, message))
    root.addHandler(progress)
    moved = False
    try:
        converter = Converter(source)
        try:
            converter.convert(part, multi_processing=False)
        finally:
            converter.close()
        if not os.path.isfile(part):
            raise RuntimeError("pdf2docx wrote no file")
        os.replace(part, target)
        moved = True
    finally:
        root.removeHandler(progress)
        if not moved:
            remove_part(part)
    write_line(out, {"type": "done", "skipped": progress.skipped})
    return EXIT_DONE


def send_quietly(out, obj):
    """Writes a last protocol line; a stream that is gone already is no new error."""
    try:
        write_line(out, obj)
    except Exception:
        pass


def run(out, argv):
    """Does what `argv` asks, reporting on the protocol stream `out`; returns the exit code."""
    try:
        request = parse_args(argv)
        if request is None:
            print("usage: converter --in <pdf> --out <docx> | --self-check", file=sys.stderr)
            write_line(out, {"type": "error", "code": "failed"})
            return EXIT_FAILED
        kind, source, target = request
        if kind == "self-check":
            return self_check(out)
        return convert(out, source, target)
    except ProtocolBroken:
        # The app closed the stream: nobody reads a last line any more.
        print("converter: the protocol stream is closed; stopping", file=sys.stderr)
        return EXIT_FAILED
    except (Exception, SystemExit):
        # pdf2docx raises SystemExit on import when PyMuPDF's version does not suit it.
        traceback.print_exc(file=sys.stderr)
        send_quietly(out, {"type": "error", "code": "failed"})
        return EXIT_FAILED


def main(argv):
    out = open_protocol()
    try:
        return run(out, argv)
    finally:
        sys.stderr.flush()
        try:
            out.close()
        except OSError:
            pass


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

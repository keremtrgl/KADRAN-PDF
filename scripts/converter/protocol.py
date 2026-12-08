"""The PDF to Word helper's protocol: one JSON object per line on stdout.

Lines (see the plan's "Yardımcı protokolü"):
    {"type":"progress","done":k,"total":n}   n = 2 x pages (parsing + creating)
    {"type":"done","skipped":[k,...]}         pages (1-based) pdf2docx could not
                                             convert and left out; [] if none
    {"type":"error","code":"encrypted"|"corrupt"|"failed"}
    {"type":"ok","versions":{...}}           (--self-check only)

Libraries print to stdout too (PyMuPDF 1.x prints its `fitz` deprecation
warning there). So the protocol goes to a private duplicate of the original
stdout, and stdout itself, at both the Python and the file descriptor level,
is pointed at stderr. Stdlib only.
"""

import json
import logging
import os
import re
import sys

# pdf2docx colours its stage lines: "\033[1;36m[3/4] Parsing pages...\033[0m".
_ANSI = re.compile(r"\x1b\[[0-9;]*m")
_STAGE = re.compile(r"^\[(\d)/4\]")
_PAGE = re.compile(r"^\((\d+)/(\d+)\) Page \d+$")
# pdf2docx's ignore_page_error (on by default) logs this and goes on without the page.
_IGNORED = re.compile(r"^Ignore page (\d+) due to ")

_PARSING = 3
_CREATING = 4


class ProtocolBroken(BaseException):
    """The protocol stream cannot be written (the app closed it): the run must end.

    A BaseException, so pdf2docx's `except Exception` around each page cannot
    swallow it as a page error.
    """


class ProgressHandler(logging.Handler):
    """Turns pdf2docx's log lines into progress messages.

    pdf2docx logs "[3/4] Parsing pages..." and "[4/4] Creating pages...",
    and within each stage "(i/n) Page k". Parsing page i is done = i,
    creating page i is done = n + i, both out of total = 2n (n from the
    parsing stage). `emit` gets each message as a dict.

    "Ignore page k due to ..." lines (pdf2docx left page k out) are collected
    in `skipped` (1-based, sorted, once each). If `emit` fails, `broken` is
    set and ProtocolBroken is raised, now and on every later message.
    """

    def __init__(self, emit):
        super().__init__(level=logging.INFO)
        self._send = emit
        self._stage = None
        self._pages = None
        self._skipped = set()
        self.broken = False

    @property
    def skipped(self):
        return sorted(self._skipped)

    def emit(self, record):
        try:
            message = _ANSI.sub("", record.getMessage()).strip()
        except Exception:
            return
        ignored = _IGNORED.match(message)
        if ignored:
            self._skipped.add(int(ignored.group(1)))
            return
        stage = _STAGE.match(message)
        if stage:
            self._stage = int(stage.group(1))
            return
        page = _PAGE.match(message)
        if not page or self._stage not in (_PARSING, _CREATING):
            return
        i, n = int(page.group(1)), int(page.group(2))
        if not 1 <= i <= n:
            return
        if self._stage == _PARSING:
            self._pages = n
            done = i
        else:
            if self._pages is None:
                self._pages = n
            done = self._pages + i
        total = 2 * self._pages
        self._deliver({"type": "progress", "done": min(done, total), "total": total})

    def _deliver(self, message):
        if self.broken:
            raise ProtocolBroken()
        try:
            self._send(message)
        except Exception as error:
            self.broken = True
            raise ProtocolBroken() from error


def open_protocol():
    """Returns the protocol stream and sends everything else on stdout to stderr.

    The stream is a duplicate of file descriptor 1, opened as UTF-8 text
    with line buffering. Then fd 1 is made a copy of fd 2 (so C code and
    stream objects made earlier write to stderr) and sys.stdout = sys.stderr.
    """
    for stream in (sys.stdout, sys.stderr):
        if stream is not None:
            stream.flush()
    protocol = os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n", buffering=1)
    os.dup2(2, 1)
    sys.stdout = sys.stderr
    return protocol


def write_line(stream, obj):
    """Writes `obj` as one line of JSON (ASCII, so no code page can garble it) and flushes."""
    stream.write(json.dumps(obj, ensure_ascii=True, separators=(",", ":")) + "\n")
    stream.flush()

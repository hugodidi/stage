"""Portable reader for trusted .stg presentations. Requires only Python 3.11+."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path, PureWindowsPath
import shutil
import stat
import tempfile
from threading import Thread
import webbrowser
from zipfile import ZipFile, ZIP_DEFLATED

FORMAT = {"format": "stage.presentation", "version": 1}
REQUIRED = {"stage.json", "source/deck.json", "source/scene.js", "source/scene.css",
            "player/index.html", "player/studio.html", "player/audience.html",
            "player/private.js", "player/public.js", "player/slides.pdf"}
LIMIT = 4 * 1024**3


def check(archive):
    seen = set()
    size = 0
    for entry in archive.infolist():
        name = entry.filename
        size += entry.file_size
        parts = name.split("/")
        if (len(seen) >= 50000 or size > LIMIT or name.casefold() in seen or
                name != entry.orig_filename or any(ord(c) < 32 or c in '\\:*?"<>|' for c in name)
                or any(not part or part.endswith((' ', '.')) or PureWindowsPath(part).is_reserved()
                       for part in parts) or stat.S_ISLNK(entry.external_attr >> 16)
                or (name != "stage.json" and parts[0] not in {"player", "source"})):
            raise ValueError(f"Invalid or oversized package entry: {name!r}")
        seen.add(name.casefold())
    if not REQUIRED.issubset(archive.namelist()) or archive.getinfo("stage.json").file_size > 1024:
        raise ValueError("Missing STAGE package files")
    if json.loads(archive.read("stage.json")) != FORMAT:
        raise ValueError("Unknown STAGE package or version")


def pack(project, bundle, output, manifest=None):
    if output.suffix.lower() != '.stg' or output.exists() or output.is_relative_to(project):
        raise ValueError("Choose a new .stg file outside your project")
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        path = Path(tmp) / 'new.stg'
        with ZipFile(path, 'w', compression=ZIP_DEFLATED, compresslevel=4) as archive:
            archive.writestr('stage.json', json.dumps(FORMAT))
            archive.write(manifest or project / "deck.json", "source/deck.json")
            for name in ('scene.js', 'scene.css'):
                archive.write(bundle / name, 'source/' + name)
            for item in sorted(bundle.rglob('*')):
                if item.is_file():
                    archive.write(item, 'player/' + item.relative_to(bundle).as_posix())
            # Original assets also belong to the editable source. Derived GLBs stay in player/.
            for item in sorted((project / 'assets').rglob('*')):
                if item.is_file():
                    archive.write(item, 'source/' + item.relative_to(project).as_posix())
            check(archive)
        path.rename(output)


def extract(path, destination, part):
    if part not in ('source', 'player') or destination.exists():
        raise ValueError('Choose a new directory')
    with ZipFile(path) as archive, tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        check(archive)
        base = Path(tmp) / part
        for item in archive.infolist():
            if item.filename.startswith(part + '/'):
                dest = Path(tmp) / item.filename
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(item) as src, dest.open('xb') as target:
                    shutil.copyfileobj(src, target)
        base.rename(destination)


@contextmanager
def serve(target):
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=target)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


def play(path, studio=False):
    from threading import Event
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / 'presentation'
        extract(path, dest, 'player')
        with serve(dest) as url:
            link = url + ('studio.html' if studio else 'index.html')
            print(f'{link}\nCtrl+C para cerrar STAGE.', flush=True)
            webbrowser.open(link)
            try:
                Event().wait()
            except KeyboardInterrupt:
                pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description="Open a trusted STAGE file")
    parser.add_argument('file', type=Path, nargs='?')
    parser.add_argument('--studio', action='store_true')
    args = parser.parse_args()
    if not args.file:
        from tkinter import Tk, filedialog
        Tk().withdraw()
        name = filedialog.askopenfilename(filetypes=[('STAGE', '*.stg')])
        if not name:
            raise SystemExit
        args.file = Path(name)
    play(args.file, args.studio)

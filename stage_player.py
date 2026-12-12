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


class Workshop:
    """Isolated working copies for a local player session. Never write into the opened file."""
    def __init__(self, root, archive):
        from threading import Lock
        self.root, self.lock = root, Lock()
        self.load(archive, archive.name)

    def load(self, archive, name):
        from uuid import uuid4
        folder = self.root / uuid4().hex
        folder.mkdir()
        try:
            extract(archive, folder / 'source', 'source')
            extract(archive, folder / 'player', 'player')
            runtime = Path(__file__).with_name('runtime')
            if runtime.is_dir():
                shutil.copytree(runtime, folder / 'player', dirs_exist_ok=True)
        except Exception:
            shutil.rmtree(folder)
            raise
        old = getattr(self, 'folder', None)
        self.folder, self.name = folder, name
        if old:
            shutil.rmtree(old)

    def export(self, payload, kind, temp):
        from stage import read_deck, write_data, capture
        source = self.folder / 'source'
        manifest = temp / 'deck.json'
        manifest.write_bytes(payload)
        data = read_deck(source, manifest)
        points, styles = data['points'], data.get('textStyles', {})
        bundle = temp / 'player'
        shutil.copytree(self.folder / 'player', bundle)
        write_data(bundle / 'private.js', points, styles)
        write_data(bundle / 'public.js', [{k:v for k,v in p.items() if k != 'notes'} for p in points], styles)
        if kind == 'mp4' and not shutil.which('ffmpeg'):
            raise ValueError('Instala FFmpeg para exportar vídeo.')
        if kind == 'stg':
            # Update the printable copy and all thumbnails from the same document snapshot.
            capture(bundle, len(points), False, 24, False)
            # Review strips and a rendered film belong to a specific previous cut.
            if (bundle / 'review').is_dir():
                shutil.rmtree(bundle / 'review')
            (bundle / 'film.mp4').unlink(missing_ok=True)
            out = temp / 'editable.stg'
            pack(source, bundle, out, manifest)
            # Refresh only the temporary working copy for the console and the slide rail.
            live = self.folder / 'player'
            for name in ['private.js', 'public.js', 'slides.pdf', 'storyboard.jpg',
                         *(f'{i}.jpg' for i in range(len(points)))]:
                shutil.copyfile(bundle / name, live / name)
            shutil.copyfile(manifest, source / 'deck.json')
            return out
        capture(bundle, len(points), kind == 'mp4', 24, False)
        return bundle / ('film.mp4' if kind == 'mp4' else 'slides.pdf')


@contextmanager
def serve(target, workshop=None):
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def end_headers(self):
            if workshop:
                self.send_header('Cache-Control', 'no-store')
            super().end_headers()

        def do_GET(self):
            if workshop:
                self.directory = str(workshop.folder / 'player')
                if self.path == '/_stage':
                    self.send_json({'name':workshop.name, 'session':workshop.folder.name})
                    return
            super().do_GET()

        def send_json(self, data, status=200):
            result = json.dumps(data).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(result)))
            self.end_headers()
            self.wfile.write(result)

        def do_POST(self):
            from urllib.parse import unquote
            kind = self.path.removeprefix('/_stage/')
            if (not workshop or self.path not in ('/_stage/open','/_stage/stg','/_stage/pdf','/_stage/mp4')
                    or self.headers.get('Origin') != origin or self.headers.get('Host') != origin[7:]):
                self.send_error(403)
                return
            if not workshop.lock.acquire(blocking=False):
                self.send_json({'error':'Hay otra operación en curso.'}, 409)
                return
            try:
                if self.headers.get('X-Stage-Session') != workshop.folder.name:
                    raise ValueError('Se ha abierto otra presentación. Recarga el Taller.')
                size = int(self.headers.get('Content-Length', '0'))
                if size <= 0 or size > (LIMIT if kind == 'open' else 32*1024**2):
                    raise ValueError('Tamaño de archivo no válido.')
                with tempfile.TemporaryDirectory() as tmp:
                    temp = Path(tmp)
                    if kind == 'open':
                        archive = temp / 'incoming.stg'
                        with archive.open('wb') as stream:
                            while size:
                                chunk = self.rfile.read(min(size, 1024**2))
                                if not chunk:
                                    raise ValueError('Archivo incompleto.')
                                stream.write(chunk)
                                size -= len(chunk)
                        workshop.load(archive, unquote(self.headers.get('X-Stage-Name', 'Charla.stg')))
                        self.send_json({'ok':True})
                        return
                    result = workshop.export(self.rfile.read(size), kind, temp)
                    self.send_response(200)
                    self.send_header('Content-Type', {'pdf':'application/pdf','mp4':'video/mp4',
                                                       'stg':'application/octet-stream'}[kind])
                    self.send_header('Content-Length', str(result.stat().st_size))
                    self.end_headers()
                    with result.open('rb') as stream:
                        shutil.copyfileobj(stream, self.wfile)
            except ImportError:
                self.send_json({'error':'Abre el Taller con uv run --frozen python stage_player.py y el archivo .stg.'}, 500)
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as error:
                self.send_json({'error':str(error)[:350]}, 400)
            finally:
                workshop.lock.release()

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=target)) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield origin + '/'
        finally:
            server.shutdown()
            thread.join()


def play(path, studio=False, *, desktop=True):
    from threading import Event
    with tempfile.TemporaryDirectory() as tmp:
        workshop = Workshop(Path(tmp), path)
        with serve(workshop.folder / 'player', workshop) as url:
            link = url + ('studio.html' if studio else 'index.html')
            print(f'{link}\nCtrl+C para cerrar STAGE.', flush=True)
            if desktop:
                try:
                    from stage_desktop import run_desktop
                    run_desktop(link)
                    return
                except Exception as error:
                    print(f'Modo navegador sin control del escritorio: {error}', flush=True)
            webbrowser.open(link)
            try:
                Event().wait()
            except KeyboardInterrupt:
                pass


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description="Open a trusted STAGE file")
    parser.add_argument('file', type=Path, nargs='?')
    parser.add_argument('--studio', action='store_true')
    parser.add_argument('--browser', action='store_true', help='Use the default browser without native display control')
    args = parser.parse_args()
    if not args.file:
        from tkinter import Tk, filedialog
        Tk().withdraw()
        name = filedialog.askopenfilename(filetypes=[('STAGE', '*.stg')])
        if not name:
            raise SystemExit
        args.file = Path(name)
    play(args.file, args.studio, desktop=not args.browser)

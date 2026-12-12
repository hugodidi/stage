"""Build standalone local presentations from trusted web scenes."""
import argparse
from stage_player import serve, play, pack, extract
import io
import json
import os
from pathlib import Path
import shutil
import tempfile
import subprocess
import math

ROOT = Path(__file__).resolve().parent


def read_deck(project, manifest=None):
    data = json.loads((manifest or project / "deck.json").read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object")
    points = data.get("points")
    if data.get("version") != 1 or not isinstance(points, list) or not points:
        raise ValueError("Expected version 1 and a non-empty points list")
    for point in points:
        if not isinstance(point, dict) or not isinstance(point.get("title"), str) or not point["title"].strip():
            raise ValueError("Every checkpoint needs a title")
        if not isinstance(point.get("notes", ""), str):
            raise ValueError("Notes must be text")
        for key, lower in (("durationMs", 1), ("holdMs", 0)):
            if key in point and (type(point[key]) is not int or not lower <= point[key] <= 600000):
                raise ValueError(f"{key} must be an integer from {lower} to 600000")
        if point.get("ease", "smooth") not in ("linear", "smooth", "cinematic"):
            raise ValueError("Unknown ease")
    return data


def read_project(project, manifest=None):
    return read_deck(project, manifest)["points"]


def write_data(path, points, styles):
    path.write_text("const points = " + json.dumps(points, ensure_ascii=True) + ";\n"
                    "globalThis.stageTextStyles = " + json.dumps(styles, ensure_ascii=True) + ";\n")


def browser_executable(pw):
    """CHROMIUM or chromium on PATH, then Playwright's own build, then the system Google Chrome."""
    found = os.getenv("CHROMIUM") or shutil.which("chromium")
    if found or Path(pw.chromium.executable_path).exists():
        return found
    return shutil.which("google-chrome")


def build(project, out, movie=False, fps=24, *, review=False, manifest=None, smooth_angle=45):
    deck = read_deck(project, manifest)
    points, styles = deck["points"], deck.get("textStyles", {})
    if movie and not shutil.which("ffmpeg"):
        raise ValueError("--movie needs FFmpeg with libx264 on PATH")
    if out.exists() or out.is_relative_to(project):
        raise ValueError("Choose a new output directory outside your project")
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        target = Path(tmp) / "bundle"
        shutil.copytree(ROOT / "runtime", target)
        for name in ("scene.js", "scene.css"):
            shutil.copyfile(project / name, target / name)
        assets = project / "assets"
        if assets.exists():
            if assets.is_symlink() or any(p.is_symlink() for p in assets.rglob("*")):
                raise ValueError("Asset symlinks are unsupported")
            shutil.copytree(assets, target / "assets")
            if smooth_angle is not None:
                from autosmooth import convert
                for path in (target / "assets").rglob("*"):
                    if path.is_file() and path.suffix.lower() == ".stl":
                        convert(path, path.with_name(path.name + ".glb"), smooth_angle)
        write_data(target / "public.js", [
            {k: v for k, v in point.items() if k != "notes"} for point in points
        ], styles)
        write_data(target / "private.js", points, styles)
        capture(target, len(points), movie, fps, review)
        target.rename(out)


def capture(target, count, movie=False, fps=24, review=False):
    from PIL import Image
    from playwright.sync_api import sync_playwright

    errors = []
    pages = []
    with serve(target) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=browser_executable(pw))
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("requestfailed", lambda request: errors.append(request.url))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url)
                   else route.abort())
        page.goto(url + "audience.html")
        for i in range(count):
            page.evaluate("i => show(i, true)", i)
            frame = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
            if errors or all(a == b for a, b in frame.getextrema()):
                raise RuntimeError(f"Checkpoint {i+1}: {errors or 'blank frame'}")
            pages.append(frame)
            frame.resize((480, 270)).save(target / f"{i}.jpg", quality=90)
        if review and count > 1:
            review_edges(page, target, count, errors)
        if movie:
            encode(page, target / "film.mp4", fps, errors)
        browser.close()
    columns = min(3, count)
    sheet = Image.new("RGB", (columns * 492 + 12, math.ceil(count / columns) * 282 + 12), "#111521")
    for number, frame in enumerate(pages):
        sheet.paste(frame.resize((480, 270)), (12 + number % columns * 492, 12 + number // columns * 282))
    sheet.save(target / "storyboard.jpg", quality=94)
    pages[0].save(target / "slides.pdf", save_all=True, append_images=pages[1:],
                  resolution=144, quality=96, subsampling=0)


def review_edges(page, target, count, errors):
    """One strip per transition, including both endpoints."""
    from PIL import Image

    folder = target / "review"
    folder.mkdir()
    for i in range(1, count):
        strip = Image.new("RGB", (1920, 216))
        for column in range(5):
            page.evaluate("""([i,k]) => show(Motion.between(points,i-1,i,
                (points[i].durationMs ?? 800)*k/4),true)""", [i, column])
            frame = Image.open(io.BytesIO(page.screenshot()))
            if errors:
                raise RuntimeError(f"Transition {i}, sample {column}: {errors}")
            strip.paste(frame.resize((384, 216)), (column * 384, 0))
        strip.save(folder / f"{i:03d}.jpg", quality=94)


def encode(page, path, fps, errors):
    """Sample the audience clock deterministically, regardless of render speed."""
    duration = page.evaluate("() => {window.track = Motion.timeline(points); return track.duration}")
    if duration <= 0:
        raise ValueError("Video requires a positive timeline duration")
    cmd = ["ffmpeg", "-v", "error", "-f", "image2pipe", "-framerate", str(fps),
           "-vcodec", "mjpeg", "-i", "-", "-an", "-c:v", "libx264", "-crf", "16",
           "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(path)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        previous = None
        for n in range(math.ceil(duration * fps / 1000)):
            position = page.evaluate("ms => track.at(ms)", n * 1000 / fps)
            if position != previous:
                page.evaluate("x => show(x,true)", position)
                frame = page.screenshot(type="jpeg", quality=96)
                if errors:
                    raise RuntimeError(f"Frame {n}: {errors}")
                previous = position
            encoder.stdin.write(frame)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["init", "build", "pack", "open", "unpack"])
    parser.add_argument("project", type=Path)
    parser.add_argument("output", nargs="?", type=Path)
    parser.add_argument("--movie", action="store_true", help="Also render film.mp4 with FFmpeg")
    parser.add_argument("--fps", type=int, choices=[24, 25, 30, 60], default=24)
    parser.add_argument("--review", action="store_true", help="Five samples per transition")
    parser.add_argument("--manifest", type=Path, help="Build with a separate deck.json from the studio")
    smoothing = parser.add_mutually_exclusive_group()
    smoothing.add_argument("--smooth-angle", type=float, default=45, help="STL crease angle in degrees")
    smoothing.add_argument("--no-smooth", action="store_true", help="Skip automatic STL to GLB conversion")
    args = parser.parse_args()
    if not 0 <= args.smooth_angle <= 180:
        parser.error("--smooth-angle must be between 0 and 180")
    if args.command == "init":
        if args.output or args.movie or args.review or args.manifest:
            parser.error("init only accepts a project directory")
        shutil.copytree(ROOT / "starter", args.project)
    elif args.command == "open":
        if args.output:
            parser.error("open only accepts the .stg path")
        play(args.project)
    elif not args.output:
        parser.error("an output path is required")
    elif args.command == "unpack":
        extract(args.project, args.output, "source")
    else:
        with tempfile.TemporaryDirectory() as tmp:
            project = args.project.resolve()
            if project.is_file():
                extract(project, Path(tmp) / "source", "source")
                project = Path(tmp) / "source"
            output = args.output.resolve()
            target = Path(tmp) / "bundle" if args.command == "pack" else output
            build(project, target, args.movie, args.fps, review=args.review, manifest=args.manifest,
                  smooth_angle=None if args.no_smooth else args.smooth_angle)
            if args.command == "pack":
                pack(project, target, output, args.manifest)

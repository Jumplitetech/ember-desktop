"""The video workspace: lists the finished videos, makes small previews, and saves edited copies. Originals are never changed."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import queue
import subprocess
import threading
import time
from pathlib import Path
from typing import Any, Callable

from PySide6.QtCore import QRectF, Qt, QUrl
from PySide6.QtGui import QColor, QFont, QFontDatabase, QFontMetricsF, QImage, QPainter

import config

FFMPEG, FFPROBE, PROJECTS = config.FFMPEG, config.FFPROBE, config.PROJECTS
KINDS = {"text", "cover", "mute", "cut", "picture", "clip", "sound"}
FILES = {"picture": "Pictures (*.png *.jpg *.jpeg *.webp)", "clip": "Videos (*.mp4 *.mov *.mkv *.webm)",
         "sound": "Sounds (*.wav *.mp3 *.m4a *.ogg *.flac)"}
SEEN = {".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm"}
QUIET = subprocess.CREATE_NO_WINDOW | subprocess.BELOW_NORMAL_PRIORITY_CLASS
THREADS = str(max(2, (os.cpu_count() or 4) // 2))  # The PC stays usable while a video is saved.
log = logging.getLogger("ember.studio")


def url(path: Path) -> str:
    return QUrl.fromLocalFile(str(path)).toString(QUrl.ComponentFormattingOption.FullyEncoded)


def run(*args: Any) -> None:
    done = subprocess.run([FFMPEG, "-y", "-nostdin", "-loglevel", "error", *map(str, args)], capture_output=True, text=True,
                          encoding="utf-8", errors="replace", creationflags=QUIET)
    if done.returncode:
        raise RuntimeError(done.stderr.strip()[-400:] or "ffmpeg stopped")


def probe(path: Path) -> dict[str, Any]:
    raw = subprocess.run([FFPROBE, "-v", "error", "-of", "json", "-show_entries",
                          "stream=codec_type,width,height,r_frame_rate:format=duration", str(path)],
                         capture_output=True, text=True, encoding="utf-8", errors="replace", creationflags=QUIET)
    data = json.loads(raw.stdout or "{}")
    streams = data.get("streams", [])
    video = next((s for s in streams if s["codec_type"] == "video"), {})
    top, _, bottom = video.get("r_frame_rate", "30/1").partition("/")
    rate = float(top) / float(bottom or 1) if float(bottom or 1) else 30.0
    return {"duration": float(data.get("format", {}).get("duration") or 0), "width": int(video.get("width", 0)),
            "height": int(video.get("height", 0)), "rate": rate if 1 <= rate <= 120 else 30.0,
            "sound": any(s["codec_type"] == "audio" for s in streams)}


def number(value: Any, low: float, high: float, other: float) -> float:
    try:
        value = float(value)
    except (TypeError, ValueError):
        return other
    return min(high, max(low, value)) if value == value else other


def clean(edits: dict[str, Any], duration: float) -> dict[str, Any]:
    """The edits with every number in its range. Times are those of the original video."""
    start = number(edits.get("start"), 0, duration, 0)
    end = number(edits.get("end"), 0, duration, duration)
    items = []
    for raw in edits.get("items", []):
        if raw.get("kind") not in KINDS:
            continue
        begin = number(raw.get("from"), 0, duration, 0)
        items.append({**raw, "from": begin, "to": max(begin, number(raw.get("to"), 0, duration, duration)),
                      "x": number(raw.get("x"), 0, 1, .5), "y": number(raw.get("y"), 0, 1, .5),
                      "w": number(raw.get("w"), .02, 1, .4), "h": number(raw.get("h"), .01, 1, .1),
                      "size": number(raw.get("size"), .015, .12, .035), "volume": number(raw.get("volume"), 0, 2, 1)})
    return {"start": start, "end": end, "items": items}


def order(edits: dict[str, Any]) -> list[tuple[str, Any, Any]]:
    """What plays after what: parts of the original without the cuts, with the added clips in between."""
    keep = [(edits["start"], edits["end"])]
    for cut in (i for i in edits["items"] if i["kind"] == "cut"):
        keep = [part for a, b in keep for part in ((a, min(b, cut["from"])), (max(a, cut["to"]), b)) if part[1] > part[0]]
    keep = sorted({part for part in keep if part[1] - part[0] >= .04})
    clips = sorted((i for i in edits["items"] if i["kind"] == "clip"), key=lambda i: i["from"])
    plan: list[tuple[str, Any, Any]] = []
    for a, b in keep:
        while clips and clips[0]["from"] < b - .04:
            clip = clips.pop(0)
            if clip["from"] > a + .04:
                plan.append(("part", a, clip["from"]))
                a = clip["from"]
            plan.append(("clip", clip, None))
        plan.append(("part", a, b))
    return plan + [("clip", clip, None) for clip in clips]


def draw_text(item: dict[str, Any], width: int, height: int, family: str) -> QImage:
    size = item["size"] * height
    font = QFont(family)
    font.setPixelSize(max(8, round(size)))
    font.setWeight(QFont.Weight.Bold)
    flags = Qt.AlignmentFlag.AlignCenter | Qt.TextFlag.TextWordWrap
    box = QFontMetricsF(font).boundingRect(QRectF(0, 0, width * .86 - size * 1.2, height), int(flags), str(item.get("text", "")))
    image = QImage(round(box.width() + size * 1.2) + 2, round(box.height() + size * .7) + 2, QImage.Format.Format_ARGB32)
    image.fill(Qt.GlobalColor.transparent)
    painter = QPainter(image)
    painter.setRenderHints(QPainter.RenderHint.Antialiasing | QPainter.RenderHint.TextAntialiasing)
    painter.setPen(Qt.PenStyle.NoPen)
    painter.setBrush(QColor(11, 16, 32, 209))
    painter.drawRoundedRect(QRectF(image.rect()), size * .35, size * .35)
    color = QColor(str(item.get("color", "")))
    painter.setPen(color if color.isValid() else QColor("#ffffff"))
    painter.setFont(font)
    painter.drawText(QRectF(image.rect()), int(flags), str(item.get("text", "")))
    painter.end()
    return image


def save(source: Path, edits: dict[str, Any], target: Path, work: Path, family: str = "Inter",
         progress: Callable[[float], None] = lambda part: None) -> float:
    """Writes the edited copy to target and returns its length in seconds."""
    info = probe(source)
    width, height, length = info["width"], info["height"], info["duration"]
    edits = clean(edits, length)
    plan = order(edits)
    if not plan:
        raise ValueError("Nothing is left of the video. Remove one of the cuts.")
    work.mkdir(parents=True, exist_ok=True)
    inputs = ["-i", source]
    graph: list[str] = ["[0:v]setsar=1[v0]"]
    count, video = 1, "v0"
    rate = f"{info['rate']:.5f}"
    sounds: list[str] = []
    same = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo"

    def add(path: Path) -> int:
        nonlocal count
        inputs.extend(["-i", path])
        count += 1
        return count - 1

    def step(text: str) -> None:
        nonlocal video
        name = f"v{len(graph)}"
        graph.append(text.replace("{in}", f"[{video}]").replace("{out}", f"[{name}]"))
        video = name

    for n, item in enumerate(edits["items"]):
        during = f"enable='between(t,{item['from']:.3f},{item['to']:.3f})'"
        x, y = item["x"] * width, item["y"] * height
        if item["kind"] == "text" and str(item.get("text", "")).strip():
            image = draw_text(item, width, height, family)
            file = work / f"text{n}.png"
            if not image.save(str(file)):
                raise RuntimeError("The text could not be drawn.")
            step(f"{{in}}[{add(file)}:v]overlay={round(x - image.width() / 2)}:{round(y - image.height() / 2)}:{during}{{out}}")
        elif item["kind"] == "picture":
            step(f"[{add(Path(item['file']))}:v]scale={max(2, round(item['w'] * width))}:-2[p{n}];"
                 f"{{in}}[p{n}]overlay=x={x:.0f}-w/2:y={y:.0f}-h/2:{during}{{out}}")
        elif item["kind"] == "cover":
            left, top = max(0, round(x - item["w"] * width / 2)), max(0, round(y - item["h"] * height / 2))
            wide = max(4, min(width - left, round(item["w"] * width)))
            tall = max(4, min(height - top, round(item["h"] * height)))
            if item.get("style") == "blur":
                step(f"{{in}}split[a{n}][b{n}];[b{n}]crop={wide}:{tall}:{left}:{top},gblur=sigma=45:steps=3[c{n}];"
                     f"[a{n}][c{n}]overlay={left}:{top}:{during}{{out}}")
            else:
                step(f"{{in}}drawbox=x={left}:y={top}:w={wide}:h={tall}:color=0x0b1020:t=fill:{during}{{out}}")

    quiet = "".join(f",volume=0:enable='between(t,{i['from']:.3f},{i['to']:.3f})'" for i in edits["items"] if i["kind"] == "mute")
    graph.append(f"[0:a]{same}{quiet}[a]" if info["sound"] else f"anullsrc=r=48000:cl=stereo,atrim=0:{length:.3f}[a]")
    for n, item in enumerate(i for i in edits["items"] if i["kind"] == "sound"):
        graph.append(f"[{add(Path(item['file']))}:a]{same},volume={item['volume']:.2f},adelay={round(item['from'] * 1000)}:all=1[s{n}]")
        sounds.append(f"[s{n}]")
    audio = "a"
    if sounds:
        graph.append(f"[a]{''.join(sounds)}amix=inputs={len(sounds) + 1}:duration=first:normalize=0,alimiter=limit=0.95:level=0[mix]")
        audio = "mix"

    parts = sum(kind == "part" for kind, *_ in plan)
    if parts:
        graph.append(f"[{video}]split={parts}" + "".join(f"[pv{n}]" for n in range(parts)))
        graph.append(f"[{audio}]asplit={parts}" + "".join(f"[pa{n}]" for n in range(parts)))
    else:
        graph += [f"[{video}]nullsink", f"[{audio}]anullsink"]
    joined, total, part = "", 0.0, 0
    for n, (kind, one, two) in enumerate(plan):
        if kind == "part":
            graph.append(f"[pv{part}]trim={one:.3f}:{two:.3f},setpts=PTS-STARTPTS,fps={rate},format=yuv420p[jv{n}]")
            graph.append(f"[pa{part}]atrim={one:.3f}:{two:.3f},asetpts=PTS-STARTPTS[ja{n}]")
            part += 1
            total += two - one
        else:
            clip = Path(one["file"])
            about = probe(clip)
            index = add(clip)
            graph.append(f"[{index}:v]scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:"
                         f"color=0x0b1020,setsar=1,fps={rate},format=yuv420p,setpts=PTS-STARTPTS[jv{n}]")
            graph.append(f"[{index}:a]{same},asetpts=PTS-STARTPTS[ja{n}]" if about["sound"]
                         else f"anullsrc=r=48000:cl=stereo,atrim=0:{about['duration']:.3f}[ja{n}]")
            total += about["duration"]
        joined += f"[jv{n}][ja{n}]"
    graph.append(f"{joined}concat=n={len(plan)}:v=1:a=1[outv][outa]")

    half = target.with_name(target.stem + ".part.mp4")
    command = [FFMPEG, "-y", "-nostdin", "-loglevel", "error", "-progress", "pipe:1", *map(str, inputs), "-filter_complex", ";".join(graph),
               "-map", "[outv]", "-map", "[outa]", "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p",
               "-threads", THREADS, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(half)]
    errors = work / "errors.txt"
    with errors.open("w", encoding="utf-8") as sink:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=sink, text=True, creationflags=QUIET)
        for line in process.stdout or ():
            if line.startswith("out_time_us=") and line[12:].strip().isdigit():
                progress(min(.99, int(line[12:]) / 1e6 / max(total, .1)))
    if process.wait():
        raise RuntimeError(errors.read_text(encoding="utf-8", errors="replace").strip()[-400:] or "ffmpeg stopped")
    made = probe(half)["duration"]
    if abs(made - total) > .5:
        raise RuntimeError(f"The new video is {made:.1f} seconds long, but {total:.1f} were expected.")
    half.rename(target)  # Fails when the name is taken, so nothing is written over.
    return made


class Studio:
    """The window asks, a worker answers. `send` must be safe to call from any thread."""

    def __init__(self, folder: Path, send: Callable[[dict[str, Any]], None], fonts: Path, projects: Path = PROJECTS) -> None:
        self._folder, self._send, self._projects = folder, send, projects
        number_ = QFontDatabase.addApplicationFont(str(fonts / "Inter.ttf"))
        families = QFontDatabase.applicationFontFamilies(number_) if number_ >= 0 else []
        self._family = families[0] if families else "Arial"
        self._known: dict[str, dict[str, Any]] = {}
        self._added: set[str] = set()  # Files the person picked. No other file can get into a video.
        self._jobs: queue.Queue[Any] = queue.Queue()
        self._thumbs: queue.Queue[Any] = queue.Queue()
        self._started = False

    def ask(self, data: dict[str, Any]) -> None:
        if not self._started:
            self._started = True
            for jobs in (self._jobs, self._thumbs):
                threading.Thread(target=self._work, args=(jobs,), daemon=True).start()
        kind = data.get("do")
        if kind == "draft":
            self._draft(data)
        elif kind == "folder":
            if data.get("id") in self._known:
                subprocess.Popen(["explorer", "/select,", str(Path(data["id"]))])
        elif kind in {"list", "recent", "open", "save"}:
            (self._thumbs if kind == "recent" else self._jobs).put((getattr(self, "_" + kind), data))

    def _work(self, jobs: queue.Queue[Any]) -> None:
        while True:
            do, data = jobs.get()
            try:
                do(data)
            except Exception as error:
                log.exception("the video workspace could not finish %s", getattr(do, "__name__", do))
                self._send({"error": str(error), "saving": None})

    def _key(self, path: Path) -> str:
        stat = path.stat()
        return hashlib.sha1(f"{path}|{stat.st_size}|{stat.st_mtime_ns}".encode()).hexdigest()[:20]

    def _place(self, kind: str, name: str) -> Path:
        folder = self._folder / kind
        folder.mkdir(parents=True, exist_ok=True)
        return folder / name

    def _list(self, data: dict[str, Any]) -> None:
        videos = []
        for path in [*self._projects.glob("*/out/*.mp4"), *self._projects.glob("*/out/edited/*.mp4")]:
            if path.name.endswith(".part.mp4"):
                continue
            stat = path.stat()
            edited = path.parent.name == "edited"
            thumb = self._place("thumbs", self._key(path) + ".jpg")
            videos.append({"id": str(path), "name": path.stem, "project": path.relative_to(self._projects).parts[0], "at": stat.st_mtime,
                           "size": stat.st_size, "edited": edited, "thumb": url(thumb) if thumb.exists() else ""})
        videos.sort(key=lambda v: (not v["edited"], v["project"], v["name"]))
        self._known = {v["id"]: v for v in videos}
        self._send({"videos": videos})
        missing = [Path(v["id"]) for v in videos if not v["thumb"]]
        if missing:
            self._thumbs.put((self._make_thumbs, missing))

    def _make_thumbs(self, paths: list[Path]) -> None:
        ready: dict[str, str] = {}
        for n, path in enumerate(paths, 1):
            try:
                ready[str(path)] = url(self._thumb(path))
            except Exception:
                log.warning("no small picture for %s", path)
            if len(ready) >= 8 or n == len(paths):
                self._send({"thumbs": ready})
                ready = {}

    def _thumb(self, path: Path) -> Path:
        thumb = self._place("thumbs", self._key(path) + ".jpg")
        if not thumb.exists():
            cover = path.with_name(path.stem + "_cover.png")
            still = path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
            source = path if still else cover if cover.exists() else None
            run(*(["-i", source] if source else ["-ss", .8, "-i", path]), "-frames:v", 1, "-vf", "scale=200:-2", "-q:v", 4, thumb)
        return thumb

    def _recent(self, data: dict[str, Any]) -> None:
        """The newest pictures and videos of the work that is going on."""
        since, found = time.time() - 1800, []
        for project in self._projects.iterdir():
            for name in ("out", "out/edited", "img", "images", "clips", "cache", "render"):
                try:
                    with os.scandir(project / name) as files:
                        found += [(f.stat().st_mtime, f.path) for f in files
                                  if Path(f.name).suffix.lower() in SEEN and not f.name.endswith(".part.mp4") and f.stat().st_mtime > since]
                except OSError:
                    continue
        recent = []
        for at, name in sorted(found, reverse=True)[:8]:
            if time.time() - at < 2:
                continue  # Still being written.
            try:
                path = Path(name)
                recent.append({"id": str(path), "name": path.name, "project": path.relative_to(self._projects).parts[0], "at": at,
                               "thumb": url(self._thumb(path))})
            except Exception:
                continue
        self._send({"recent": recent})

    def _open(self, data: dict[str, Any]) -> None:
        if data["id"] not in self._known:
            raise ValueError("That video is not in the list.")
        path = Path(data["id"])
        info = probe(path)
        key = self._key(path)
        preview = self._place("previews", key + ".webm")
        if not preview.exists():
            half = preview.with_name(key + ".part.webm")
            run("-i", path, "-vf", "scale=480:-2", "-r", 24, "-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", 8, "-b:v", "1200k",
                "-g", 12, "-threads", THREADS, "-c:a", "libopus", "-b:a", "96k", half)
            os.replace(half, preview)
        edits = None
        try:
            edits = json.loads(self._place("drafts", key + ".json").read_text(encoding="utf-8"))
            self._added |= {i["file"] for i in edits["items"] if i.get("file") and Path(i["file"]).exists()}
            edits["items"] = [i for i in edits["items"] if not i.get("file") or i["file"] in self._added]
        except (OSError, ValueError, KeyError):
            pass
        self._send({"opened": {"id": data["id"], "url": url(preview), "edits": edits, **info}})

    def _draft(self, data: dict[str, Any]) -> None:
        if data.get("id") in self._known:
            self._place("drafts", self._key(Path(data["id"])) + ".json").write_text(json.dumps(data["edits"], ensure_ascii=False), encoding="utf-8")

    def picked(self, kind: str, name: str) -> None:
        """The person chose a file in the Windows dialog."""
        self.ask({})
        self._jobs.put((self._pick, (kind, Path(name))))

    def _pick(self, what: tuple[str, Path]) -> None:
        kind, path = what
        info = probe(path)
        if kind == "sound" and not info["sound"] or kind != "sound" and not info["width"]:
            raise ValueError("That file cannot be used here.")
        self._added.add(str(path))
        self._send({"picked": {"kind": kind, "file": str(path), "name": path.name, "duration": info["duration"],
                               "shape": info["height"] / info["width"] if info["width"] else 1,
                               "url": "" if kind == "sound" else url(self._thumb(path))}})

    def _save(self, data: dict[str, Any]) -> None:
        if data["id"] not in self._known:
            raise ValueError("That video is not in the list.")
        for item in data["edits"].get("items", []):
            if item.get("kind") in FILES and item.get("file") not in self._added:
                raise ValueError("Pick the added file again.")
        source = Path(data["id"])
        folder = source.parent if source.parent.name == "edited" else source.parent / "edited"
        folder.mkdir(exist_ok=True)
        stem = source.stem.rsplit("_edit", 1)[0]
        n = 1
        while (target := folder / f"{stem}_edit{n}.mp4").exists():
            n += 1
        last = [0.0]

        def progress(part: float) -> None:
            if time.monotonic() - last[0] > .3:
                last[0] = time.monotonic()
                self._send({"saving": part})
        self._send({"saving": 0, "error": ""})
        length = save(source, data["edits"], target, self._folder / "work", self._family, progress)
        self._list({})
        self._send({"saving": None, "saved": {"id": str(target), "name": target.stem, "seconds": length}})

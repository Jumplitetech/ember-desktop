"""What differs between PCs and people. Copy ember.example.json to ember.json and change it there. Git ignores ember.json."""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
try:
    _MINE: dict[str, Any] = json.loads((ROOT / "ember.json").read_text(encoding="utf-8"))
except FileNotFoundError:
    _MINE = {}


def _path(key: str, other: Any) -> Path:
    return Path(_MINE.get(key) or other).expanduser()


ABOUT = str(_MINE.get("about") or "")  # Who the person is and what they work on, added to Ember's instructions.
PROFILE = next((p for p in (ROOT / "ember/BUSINESS.md", ROOT / "ember/CLAUDE.md") if p.exists()), ROOT / "ember/CLAUDE.md")  # What the skills know about the business.
WORKSPACE = _path("workspace", ROOT / "workspace")  # The folder Claude Code works in.
CLAUDE = str(_path("claude", shutil.which("claude") or Path.home() / ".local/bin/claude.exe"))
LOCALDIVE_PYTHON = str(_path("localdive_python", Path(sys.executable).with_name("python.exe")))
SPEECH = _path("speech_cpp", ROOT / "speech.cpp")
FFMPEG = str(_path("ffmpeg", shutil.which("ffmpeg") or "ffmpeg"))
FFPROBE = str(_path("ffprobe", shutil.which("ffprobe") or "ffprobe"))
PROJECTS = _path("projects", Path.home() / "Videos")  # The Videos page lists PROJECTS/*/out/*.mp4.
PRIVATE = [Path(folder).expanduser() for folder in _MINE.get("private_folders", [])]  # Files here can never be attached.

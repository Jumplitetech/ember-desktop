"""Gets the voice and the hearing, asks about the business, and writes the settings. The installer runs it.
python tools/setup.py             everything
python tools/setup.py --voice     only the voice
python tools/setup.py --questions only the questions"""
from __future__ import annotations

import hashlib
import json
import shutil
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE = "vits-piper-en_US-amy-medium"
VOICE_URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{VOICE}.tar.bz2"
VOICE_SHA = "9a5d1fc497f85e8022b785bff5f8105203b1e33099ee6265203efc70b0cb0264"
PIPER_URL = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip"
PIPER_SHA = "f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea"
QUESTIONS = [
    ("name", "Your name"),
    ("business", "The name of your business"),
    ("does", "What it does, in one sentence"),
    ("customers", "Who your customers are"),
    ("place", "Your town or area"),
    ("contact", "Email, phone and website for your signature"),
    ("tone", "How you like to sound (for example: warm and simple)"),
]


def download(url: str, sha: str, target: Path) -> None:
    """A download is checked before it is opened."""
    with urllib.request.urlopen(url, timeout=60) as source, target.open("wb") as file:
        shutil.copyfileobj(source, file)
    with target.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != sha:
            raise SystemExit("A download is damaged or was changed. Run this again.")


def get_voice(folder: Path) -> None:
    """The quick voice, and the eSpeak NG library that Piper ships."""
    folder.mkdir(parents=True, exist_ok=True)
    if not (folder / VOICE).exists():
        print("Getting the voice (64 MB)...", flush=True)
        with tempfile.TemporaryDirectory(dir=folder) as work:
            packed = Path(work) / "voice.tar.bz2"
            download(VOICE_URL, VOICE_SHA, packed)
            with tarfile.open(packed) as archive:
                archive.extractall(work, filter="data")
            (Path(work) / VOICE).rename(folder / VOICE)
    if not (folder / "espeak").exists():
        print("Getting the pronunciation (21 MB)...", flush=True)
        with tempfile.TemporaryDirectory(dir=folder) as work:
            packed = Path(work) / "piper.zip"
            download(PIPER_URL, PIPER_SHA, packed)
            with zipfile.ZipFile(packed) as archive:
                archive.extractall(work, [name for name in archive.namelist() if name.startswith("piper/espeak-ng")])
            (Path(work) / "piper").rename(folder / "espeak")


def get_hearing() -> None:
    from localdive.voice import models
    print("Getting the hearing (208 MB)...", flush=True)
    models.ensure_models(["stt-whisper-base", models.DEFAULT_VAD])


def write_settings(root: Path, answers: dict[str, str]) -> None:
    """ember.json keeps what is already in it. BUSINESS.md is only written once, so the person's own changes stay."""
    file = root / "ember.json"
    mine = json.loads(file.read_text(encoding="utf-8")) if file.exists() else {}
    known = {key: " ".join(value.split()) for key, value in answers.items() if value.strip()}
    if known.get("business"):
        mine["about"] = (f"The person is {known.get('name', 'the owner')}. They run {known['business']}."
                         + (f" What it does: {known['does'].rstrip('.')}." if "does" in known else ""))
    mine.setdefault("workspace", str(Path.home() / "Documents" / "Ember"))
    file.write_text(json.dumps(mine, indent=2, ensure_ascii=False), encoding="utf-8")
    profile = root / "ember/BUSINESS.md"
    if not profile.exists():
        lines = [f"- {label}: {known.get(key, '[not filled in]')}" for key, label in QUESTIONS]
        profile.write_text("# My business\n\nEmber's skills read this. Change it at any time.\n\n" + "\n".join(lines) + """

## Prices and terms
- Services or products and prices: [not filled in]
- Payment terms: [not filled in]
- Tax rate and tax number: [not filled in, check with your accountant]
- Next invoice number: 1001

## Rules
- Sound like a person. Plain words.
- Ask before anything is sent, posted, paid or deleted.
- Never make up a price, a date, a promise or a fact.
""", encoding="utf-8")


def ask() -> dict[str, str]:
    print("\nA few questions, so Ember knows your business. Press Enter to skip one.")
    print("The answers stay in this folder. They go to Claude when Ember works for you.\n")
    try:
        return {key: input(f"{label}: ") for key, label in QUESTIONS}
    except EOFError:
        return {}


def main() -> None:
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    if only in {"", "--voice"}:
        get_voice(ROOT / "voices")
    if only == "":
        get_hearing()
    if only == "--questions" or only == "" and not (ROOT / "ember/BUSINESS.md").exists():
        write_settings(ROOT, ask())


if __name__ == "__main__":
    main()

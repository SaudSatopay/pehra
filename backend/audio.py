"""Clips that ship with the web app: one for every spoken label, one for every
replayed night. Made once on a laptop with Polly, then served as plain files."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from xml.sax.saxutils import escape

from handlers.speak import VOICE

MANIFEST = "clips.json"  # which words each clip speaks, so a changed label is spoken again


def label_ssml(text: str) -> str:
    return f'<speak><prosody rate="90%">{escape(text)}</prosody></speak>'


def _speak_all(polly, wanted: dict[str, str], folder: Path) -> int:
    """`wanted` maps a file stem to SSML. Returns how many clips had to be made."""
    folder.mkdir(parents=True, exist_ok=True)
    manifest_path = folder / MANIFEST
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    made = 0
    for stem, ssml in sorted(wanted.items()):
        mark = hashlib.sha256(ssml.encode()).hexdigest()
        target = folder / f"{stem}.mp3"
        if manifest.get(stem) == mark and target.exists():
            continue
        spoken = polly.synthesize_speech(**VOICE, OutputFormat="mp3", Text=ssml)
        target.write_bytes(spoken["AudioStream"].read())
        manifest[stem] = mark
        made += 1
    manifest_path.write_text(json.dumps(manifest, indent=1, sort_keys=True) + "\n")
    return made


def label_clips(polly, spoken: dict[str, str], folder: Path) -> int:
    """One clip per spoken Hindi label, named for its key."""
    return _speak_all(polly, {key: label_ssml(text) for key, text in spoken.items()}, folder)


def replay_clips(polly, replay_folder: Path, folder: Path) -> int:
    """One clip per replayed night that has a message."""
    wanted = {}
    for path in sorted(replay_folder.glob("*-*.json")):
        replay = json.loads(path.read_text(encoding="utf-8"))
        message = replay.get("message")
        if message and message.get("ssml"):
            wanted[replay["id"]] = message["ssml"]
    return _speak_all(polly, wanted, folder)

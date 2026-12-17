"""Speak the clips that ship with the web app, with Amazon Polly (Kajal, neural, Hindi).

    uv run --project backend python scripts/make_audio.py

Needs AWS credentials with polly:SynthesizeSpeech. Clips already made for the same
words are left alone, so this can be run after every change to the text.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "backend"))

import boto3  # noqa: E402

import audio  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--region", default=None, help="a region where Polly has Kajal (neural)")
    args = parser.parse_args()
    polly = boto3.client("polly", region_name=args.region)
    public = REPO / "web" / "public" / "audio"
    replays = audio.replay_clips(polly, REPO / "web" / "src" / "data" / "replay",
                                 public / "replay")
    spoken_path = REPO / "web" / "src" / "i18n" / "spoken.hi.json"
    labels = 0
    if spoken_path.exists():
        spoken = json.loads(spoken_path.read_text(encoding="utf-8"))
        labels = audio.label_clips(polly, spoken, public / "labels")
    print(f"spoke {replays} replay clips and {labels} label clips into {public}")


if __name__ == "__main__":
    main()

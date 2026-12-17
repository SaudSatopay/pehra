"""The Hindi voice. Polly is asked for Kajal's neural voice; a message that has been
spoken before is not spoken again."""

import audio
from handlers import decide, harvest, speak, store
from tests.helpers import FROST_NOW, add_field, seed_memories


class Listening:
    """Stands where Polly stands and writes down what it was asked."""

    def __init__(self, polly):
        self.polly, self.asked = polly, []

    def synthesize_speech(self, **request):
        self.asked.append(request)
        return self.polly.synthesize_speech(**request)


def called_night(world) -> tuple[str, str]:
    seed_memories(world)
    field = add_field(world)
    decide.run(world, harvest.run(world, {"now": FROST_NOW}))
    return f"FIELD#{field['id']}", "NIGHT#2026-12-13"


def test_polly_request(world):
    world.polly = Listening(world.polly)
    pk, sk = called_night(world)
    speak.run(world, {"pk": pk, "sk": sk})
    first = world.polly.asked[0]
    assert first == {"Engine": "neural", "LanguageCode": "hi-IN", "VoiceId": "Kajal",
                     "OutputFormat": "ogg_opus", "TextType": "ssml",
                     "Text": store.get_night(world, pk, sk)["message"]["ssml"]}
    assert {request["OutputFormat"] for request in world.polly.asked} == {"ogg_opus", "mp3"}


def test_the_record_points_at_its_clips(world):
    pk, sk = called_night(world)
    result = speak.run(world, {"pk": pk, "sk": sk})
    record = store.get_night(world, pk, sk)
    assert record["audio"] == result["audio"]
    assert set(record["audio"]) == {"message", "message_mp3", "neighbour"}
    for key in record["audio"].values():
        stored = world.s3.get_object(Bucket=world.bucket, Key=key)
        assert stored["Body"].read()  # there is sound in it
    assert record["audio"]["message"].endswith(".ogg")
    assert world.s3.head_object(Bucket=world.bucket,
                                Key=record["audio"]["message"])["ContentType"] == "audio/ogg"


def test_same_message_reuses_its_clip(world):
    pk, sk = called_night(world)
    first = speak.run(world, {"pk": pk, "sk": sk})
    world.polly = Listening(world.polly)
    second = speak.run(world, {"pk": pk, "sk": sk})
    assert second["audio"] == first["audio"]
    assert world.polly.asked == []


def test_different_words_get_different_clips(world):
    one = speak.clip(world, "<speak>पाला</speak>", "ogg_opus")
    two = speak.clip(world, "<speak>चैन</speak>", "ogg_opus")
    assert one != two and one.startswith("voice/") and two.startswith("voice/")


def test_a_run_passes_through_what_the_next_step_needs(world):
    pk, sk = called_night(world)
    result = speak.run(world, {"pk": pk, "sk": sk, "kind": "call", "wait_seconds": 60,
                               "practice": False})
    assert {k: result[k] for k in ("pk", "sk", "kind", "wait_seconds", "practice")} == {
        "pk": pk, "sk": sk, "kind": "call", "wait_seconds": 60, "practice": False}


def test_label_clips_cover_the_dictionary(world, tmp_path):
    spoken = {"tonight.frost": "आज रात पाला", "tonight.safe": "चैन से सोइए", "done": "कर दिया"}
    world.polly = Listening(world.polly)
    written = audio.label_clips(world.polly, spoken, tmp_path)
    assert sorted(path.name for path in tmp_path.glob("*.mp3")) == [
        "done.mp3", "tonight.frost.mp3", "tonight.safe.mp3"]
    assert written == 3
    assert all(r["OutputFormat"] == "mp3" and r["VoiceId"] == "Kajal" and r["TextType"] == "ssml"
               for r in world.polly.asked)
    assert "<speak>" in world.polly.asked[0]["Text"] and "आज रात पाला" in "".join(
        r["Text"] for r in world.polly.asked)


def test_label_clips_are_not_made_twice(world, tmp_path):
    spoken = {"done": "कर दिया"}
    audio.label_clips(world.polly, spoken, tmp_path)
    world.polly = Listening(world.polly)
    assert audio.label_clips(world.polly, spoken, tmp_path) == 0
    assert world.polly.asked == []


def test_changed_words_are_spoken_again(world, tmp_path):
    audio.label_clips(world.polly, {"done": "कर दिया"}, tmp_path)
    assert audio.label_clips(world.polly, {"done": "हो गया"}, tmp_path) == 1


def test_every_replayed_night_with_a_message_gets_a_clip(world, tmp_path):
    """The replay pages point at audio/replay/<night>.mp3. One is made for each message."""
    import json
    from pathlib import Path

    replays = Path(__file__).resolve().parents[2] / "web" / "src" / "data" / "replay"
    with_words = sorted(
        bundle["id"] for bundle in (json.loads(p.read_text(encoding="utf-8"))
                                    for p in replays.glob("*-*.json")) if bundle["message"])
    made = audio.replay_clips(world.polly, replays, tmp_path)
    assert made == len(with_words) >= 4
    assert sorted(p.stem for p in tmp_path.glob("*.mp3")) == with_words
    first = json.loads((replays / f"{with_words[0]}.json").read_text(encoding="utf-8"))
    assert first["message"]["audio"] == f"audio/replay/{with_words[0]}.mp3"

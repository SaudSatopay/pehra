"""Turns a night's words into sound. Polly speaks Hindi in Kajal's neural voice.

A clip is named for the words it speaks, so the same message is never spoken
twice: tonight's call for two farmers with the same name and advice is one clip.
Telegram plays Opus in an Ogg file as a voice note; the web page plays MP3.
"""

from __future__ import annotations

import hashlib

from botocore.exceptions import ClientError

from handlers import store
from handlers.world import World, from_environment

VOICE = {"Engine": "neural", "LanguageCode": "hi-IN", "VoiceId": "Kajal", "TextType": "ssml"}
FORMATS = {"ogg_opus": ("ogg", "audio/ogg"), "mp3": ("mp3", "audio/mpeg")}


def clip(world: World, ssml: str, output_format: str) -> str:
    """The S3 key of this SSML spoken aloud, speaking it only if it has not been yet."""
    extension, content_type = FORMATS[output_format]
    key = f"voice/{hashlib.sha256(ssml.encode()).hexdigest()[:32]}.{extension}"
    try:
        world.s3.head_object(Bucket=world.bucket, Key=key)
        return key
    except ClientError as error:
        if error.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
            raise
    spoken = world.polly.synthesize_speech(**VOICE, OutputFormat=output_format, Text=ssml)
    world.s3.put_object(Bucket=world.bucket, Key=key, Body=spoken["AudioStream"].read(),
                        ContentType=content_type)
    return key


def run(world: World, event: dict) -> dict:
    record = store.get_night(world, event["pk"], event["sk"])
    audio = {}
    if record and record.get("message"):
        audio["message"] = clip(world, record["message"]["ssml"], "ogg_opus")
        audio["message_mp3"] = clip(world, record["message"]["ssml"], "mp3")
    if record and record.get("follow"):
        audio["neighbour"] = clip(world, record["follow"]["neighbour"]["ssml"], "ogg_opus")
    if audio:
        store.update_night(world, event["pk"], event["sk"], audio=audio)
    return {**event, "audio": audio}


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event)

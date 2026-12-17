"""Everything a handler reaches outside itself, in one place, so that a test or a
laptop can hand it stand-ins. Handlers never build their own clients."""

from __future__ import annotations

import json
import os
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from functools import cache
from typing import Any

USER_AGENT = "pehra-frost-watch/0.1"


@dataclass
class World:
    table: Any  # DynamoDB table resource
    s3: Any
    bucket: str
    sfn: Any
    machine_arn: str
    polly: Any
    fetch: Callable[[str], bytes]
    telegram: Any  # handlers.telegram.Bot, or a stand-in
    helper_key: str = ""
    webhook_secret: str = ""
    site_url: str = ""
    bot_name: str = ""
    daily_practice_cap: int = 200  # practice runs per day, all visitors together
    decide_later: Callable[[dict], None] | None = None


def http_get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=8) as response:  # noqa: S310
        return response.read()


def s3_client(region: str | None = None):
    """Signed links name the bucket's region (bucket.s3.<region>.amazonaws.com). A new
    bucket answers the global address with a redirect for its first hours, and a page's
    download does not survive one."""
    import boto3
    from botocore.config import Config

    return boto3.client("s3", region_name=region or os.environ.get("AWS_REGION"),
                        config=Config(signature_version="s3v4",
                                      s3={"addressing_style": "virtual"}))


@cache
def from_environment() -> World:
    """The real thing, built once per Lambda container from its environment."""
    import boto3

    from handlers.telegram import Bot

    secret: dict = {}
    if os.environ.get("SECRET_ARN"):
        raw = boto3.client("secretsmanager").get_secret_value(SecretId=os.environ["SECRET_ARN"])
        secret = json.loads(raw["SecretString"])

    def decide_later(payload: dict) -> None:
        boto3.client("lambda").invoke(FunctionName=os.environ["DECIDE_FUNCTION"],
                                      InvocationType="Event", Payload=json.dumps(payload).encode())

    return World(
        table=boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"]),
        s3=s3_client(),
        bucket=os.environ["BUCKET_NAME"],
        sfn=boto3.client("stepfunctions"),
        machine_arn=os.environ.get("STATE_MACHINE_ARN", ""),
        polly=boto3.client("polly", region_name=os.environ.get("POLLY_REGION") or None),
        fetch=http_get,
        telegram=Bot(secret.get("telegram_token", "")),
        helper_key=secret.get("helper_key", ""),
        webhook_secret=secret.get("webhook_secret", ""),
        site_url=os.environ.get("SITE_URL", ""),
        bot_name=os.environ.get("BOT_NAME", ""),
        decide_later=decide_later,
    )

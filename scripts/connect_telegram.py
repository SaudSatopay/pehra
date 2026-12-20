"""Connect a Telegram bot to a deployed Pehra stack.

    uv run --project backend python scripts/connect_telegram.py [--stack Pehra] [--region <region>]

Make the bot with @BotFather first. This asks for its token without showing it, checks it
with Telegram, puts it in the stack's secret (with a webhook secret made here, kept on later
runs), and tells Telegram to send the bot's messages to the stack's API. The token is never
printed, logged, passed on the command line or written anywhere but the secret.
"""

from __future__ import annotations

import argparse
import getpass
import json
import re
import secrets
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "backend"))

import boto3  # noqa: E402

from handlers.telegram import Bot, Post, _http_post  # noqa: E402


def stack_outputs(stack: str, region: str | None) -> dict[str, str]:
    found = boto3.client("cloudformation", region_name=region).describe_stacks(StackName=stack)
    return {o["OutputKey"]: o["OutputValue"] for o in found["Stacks"][0].get("Outputs", [])}


def secrets_client(region: str | None):
    return boto3.client("secretsmanager", region_name=region)


# A bot token is the bot's number, a colon, and a string of letters, digits, _ and -.
TOKEN_SHAPE = re.compile(r"\d+:[A-Za-z0-9_-]+")


def bare_token(pasted: str) -> str:
    """The token out of whatever was pasted: BotFather's label, spaces, line ends, or the
    control character Ctrl+V types in some terminals come along with it."""
    found = TOKEN_SHAPE.search(pasted)
    return found.group(0) if found else pasted.strip()


def connect(token: str, secret_arn: str, api_url: str, client, post: Post | None = None) -> str:
    """Store the token and point Telegram at the API. Returns the bot's username."""
    token = bare_token(token)
    bot = Bot(token, post=post)
    try:
        name = bot._json("getMe", {})["result"]["username"]
    except OSError as error:  # the Bot's errors never carry the token
        raise SystemExit(f"Telegram did not accept that token ({error}). "
                         "Nothing was changed.") from None
    value = json.loads(client.get_secret_value(SecretId=secret_arn)["SecretString"])
    value["telegram_token"] = token
    value["webhook_secret"] = value.get("webhook_secret") or secrets.token_urlsafe(32)
    client.put_secret_value(SecretId=secret_arn, SecretString=json.dumps(value))
    bot.set_webhook(api_url.rstrip("/") + "/telegram", value["webhook_secret"])
    return name


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--stack", default="Pehra")
    parser.add_argument("--region", default=None)
    args = parser.parse_args(argv)
    outputs = stack_outputs(args.stack, args.region)
    token = getpass.getpass("Bot token from @BotFather (it will not show): ")
    if not token.strip():
        raise SystemExit("No token given. Nothing was changed.")
    api = outputs["ApiUrl"].rstrip("/")
    name = connect(token, outputs["SecretArn"], api, secrets_client(args.region), post=_http_post)
    print(f"Connected: @{name} now sends what farmers tap to {api}/telegram")


if __name__ == "__main__":
    main()

"""Put the seed fields, each place's memory and the practice nights into a deployed stack.

    uv run --project backend python scripts/seed_fields.py --table <name> --bucket <name>

The names are in the stack's outputs. Running it again changes nothing and keeps
any Telegram chats already linked to a seed field.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "backend"))

import boto3  # noqa: E402

import seed  # noqa: E402
from handlers.world import World  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--table", required=True)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--region", default=None)
    args = parser.parse_args()
    world = World(table=boto3.resource("dynamodb", region_name=args.region).Table(args.table),
                  s3=boto3.client("s3", region_name=args.region), bucket=args.bucket,
                  sfn=None, machine_arn="", polly=None, fetch=lambda url: b"", telegram=None)
    print(seed.seed(world))


if __name__ == "__main__":
    main()

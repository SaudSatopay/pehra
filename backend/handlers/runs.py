"""Resuming a confirmation run that is waiting for a farmer's answer."""

from __future__ import annotations

import json

from botocore.exceptions import ClientError

# The wait this token belonged to is over: it timed out, or the run has moved on.
GONE = ("TaskTimedOut", "TaskDoesNotExist", "InvalidToken")


def resume(world, token: str, answer: str) -> bool:
    """Hands the answer to the waiting run. False if nothing was waiting any more."""
    try:
        world.sfn.send_task_success(taskToken=token, output=json.dumps({"answer": answer}))
    except ClientError as error:
        if error.response["Error"]["Code"] in GONE:
            return False
        raise
    return True

"""Task 19: the two scripts that finish a deployment, run against stand-ins for AWS and Telegram."""

import io
import json
import sys
import zipfile
from pathlib import Path

import boto3
import pytest
from moto import mock_aws

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import connect_telegram  # noqa: E402
import deploy_web  # noqa: E402

TOKEN = "123456:secret-token-from-botfather"


def telegram(calls: list, known: bool = True):
    """Telegram as the scripts meet it: getMe answers for a real token, setWebhook agrees."""

    def post(url: str, body: bytes, headers: dict) -> bytes:
        method = url.rsplit("/", 1)[1]
        calls.append({"url": url, "method": method, **json.loads(body or b"{}")})
        if not known:
            return b'{"ok": false, "description": "Unauthorized"}'
        if method == "getMe":
            return b'{"ok": true, "result": {"username": "pehra_watch_bot"}}'
        return b'{"ok": true, "result": true}'

    return post


def a_secret(client, **fields) -> str:
    value = {"telegram_token": "", "webhook_secret": "", "helper_key": "kept-helper-key", **fields}
    return client.create_secret(Name="pehra", SecretString=json.dumps(value))["ARN"]


def stored(client, arn: str) -> dict:
    return json.loads(client.get_secret_value(SecretId=arn)["SecretString"])


@mock_aws
def test_connect_puts_the_token_in_the_secret_and_points_telegram_at_the_api():
    client = boto3.client("secretsmanager", region_name="ap-south-1")
    arn = a_secret(client)
    calls: list = []
    name = connect_telegram.connect(TOKEN, arn, "https://api.example.com/", client, post=telegram(calls))
    secret = stored(client, arn)
    assert name == "pehra_watch_bot"
    assert secret["telegram_token"] == TOKEN
    assert secret["helper_key"] == "kept-helper-key"
    assert len(secret["webhook_secret"]) >= 32
    hook = next(call for call in calls if call["method"] == "setWebhook")
    assert hook["url"] == "https://api.example.com/telegram"
    assert hook["secret_token"] == secret["webhook_secret"]


@mock_aws
def test_connecting_again_keeps_the_webhook_secret():
    client = boto3.client("secretsmanager", region_name="ap-south-1")
    arn = a_secret(client, webhook_secret="w" * 40)
    connect_telegram.connect(TOKEN, arn, "https://api.example.com", client, post=telegram([]))
    assert stored(client, arn)["webhook_secret"] == "w" * 40


@mock_aws
def test_a_token_telegram_does_not_know_changes_nothing():
    client = boto3.client("secretsmanager", region_name="ap-south-1")
    arn = a_secret(client)
    calls: list = []
    with pytest.raises(SystemExit) as stop:
        connect_telegram.connect(TOKEN, arn, "https://api.example.com", client, post=telegram(calls, known=False))
    assert TOKEN not in str(stop.value)
    assert stored(client, arn)["telegram_token"] == ""
    assert [call["method"] for call in calls] == ["getMe"]


@mock_aws
def test_the_token_is_read_without_echo_and_never_printed(monkeypatch, capsys):
    client = boto3.client("secretsmanager", region_name="ap-south-1")
    arn = a_secret(client)
    outputs = {"SecretArn": arn, "ApiUrl": "https://api.example.com"}
    monkeypatch.setattr(connect_telegram, "stack_outputs", lambda stack, region: outputs)
    monkeypatch.setattr(connect_telegram, "secrets_client", lambda region: client)
    monkeypatch.setattr(connect_telegram.getpass, "getpass", lambda prompt: TOKEN)
    monkeypatch.setattr(connect_telegram, "_http_post", telegram([]))
    connect_telegram.main([])
    printed = capsys.readouterr()
    assert TOKEN not in printed.out + printed.err
    assert "@pehra_watch_bot" in printed.out


def test_the_site_zip_has_the_page_at_its_root(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html>")
    (tmp_path / "sw.js").write_text("self")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "main.js").write_text("x")
    names = zipfile.ZipFile(io.BytesIO(deploy_web.zip_site(tmp_path))).namelist()
    assert sorted(names) == ["assets/main.js", "index.html", "sw.js"]


def test_the_site_is_built_against_the_deployed_api():
    seen: dict = {}

    def run(command, cwd, env, check):
        seen.update(command=command, cwd=cwd, api=env["VITE_PEHRA_API"], check=check)

    deploy_web.build("https://abc.execute-api.ap-south-1.amazonaws.com/", run=run)
    assert seen["api"] == "https://abc.execute-api.ap-south-1.amazonaws.com"
    assert Path(seen["command"][0]).stem.lower() == "pnpm"
    assert seen["command"][1:] == ["exec", "vite", "build"]
    assert Path(seen["cwd"]).name == "web" and seen["check"] is True


class Amplify:
    """Amplify Hosting's manual deployment: make a job, take the zip, start it, report on it."""

    def __init__(self, ends: str = "SUCCEED") -> None:
        self.calls: list = []
        self.statuses = ["PENDING", "RUNNING", ends]

    def create_deployment(self, **fields):
        self.calls.append(("create", fields))
        return {"jobId": "7", "zipUploadUrl": "https://upload.example/zip"}

    def start_deployment(self, **fields):
        self.calls.append(("start", fields))
        return {}

    def get_job(self, **fields):
        self.calls.append(("job", fields))
        return {"job": {"summary": {"status": self.statuses.pop(0)}}}


def test_deploy_uploads_the_zip_then_starts_it_and_waits_for_it():
    amplify, uploads = Amplify(), []
    deploy_web.deploy(amplify, "app1", b"zip-bytes", upload=lambda url, data: uploads.append((url, data)),
                      sleep=lambda seconds: None)
    assert uploads == [("https://upload.example/zip", b"zip-bytes")]
    assert amplify.calls[0] == ("create", {"appId": "app1", "branchName": "main"})
    assert amplify.calls[1] == ("start", {"appId": "app1", "branchName": "main", "jobId": "7"})
    assert [name for name, _ in amplify.calls[2:]] == ["job", "job", "job"]


def test_a_failed_deployment_says_so():
    with pytest.raises(SystemExit, match="FAILED"):
        deploy_web.deploy(Amplify(ends="FAILED"), "app1", b"zip", upload=lambda url, data: None,
                          sleep=lambda seconds: None)


@mock_aws
def test_a_pasted_line_with_stray_characters_still_gives_the_bare_token():
    # Pasting into a hidden prompt can bring the BotFather label, spaces, a line end, or the
    # control character Ctrl+V types in some terminals. Only the token itself may be used.
    client = boto3.client("secretsmanager", region_name="ap-south-1")
    arn = a_secret(client)
    calls: list = []
    pasted = f"\x16Use this token to access the HTTP API: {TOKEN} \r\n"
    connect_telegram.connect(pasted, arn, "https://api.example.com/", client, post=telegram(calls))
    assert stored(client, arn)["telegram_token"] == TOKEN
    assert calls[0]["url"] == f"https://api.telegram.org/bot{TOKEN}/getMe"

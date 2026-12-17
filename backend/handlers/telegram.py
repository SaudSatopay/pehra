"""A small Telegram Bot API client: three calls, no library. Errors never carry the token."""

from __future__ import annotations

import json
import secrets
import urllib.error
import urllib.request
from collections.abc import Callable

API = "https://api.telegram.org"
Post = Callable[[str, bytes, dict], bytes]


def _http_post(url: str, body: bytes, headers: dict) -> bytes:
    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:  # noqa: S310
            return response.read()
    except urllib.error.HTTPError as error:
        return error.read()  # Telegram explains its refusals in the body


def _multipart(fields: dict[str, str], name: str, filename: str, content_type: str,
               data: bytes) -> tuple[bytes, str]:
    boundary = "pehra" + secrets.token_hex(12)
    parts = []
    for key, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n'
                     .encode() + value.encode() + b"\r\n")
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; '
                 f'filename="{filename}"\r\nContent-Type: {content_type}\r\n\r\n'.encode()
                 + data + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


class Bot:
    def __init__(self, token: str, post: Post | None = None) -> None:
        self._token = token
        self._post = post or _http_post

    def _call(self, method: str, body: bytes, content_type: str) -> dict:
        if not self._token:
            raise OSError("no Telegram token is set")
        try:
            raw = self._post(f"{API}/bot{self._token}/{method}", body,
                             {"Content-Type": content_type})
            reply = json.loads(raw)
        except Exception as error:  # the message could hold the address, and so the token
            raise OSError(f"Telegram {method} failed: {type(error).__name__}") from None
        if not reply.get("ok"):
            raise OSError(f"Telegram {method} refused: {reply.get('description', 'no reason')}")
        return reply

    def _json(self, method: str, fields: dict) -> dict:
        return self._call(method, json.dumps(fields).encode(), "application/json")

    def send_voice(self, chat_id, voice: bytes, caption: str, buttons=None) -> dict:
        fields = {"chat_id": str(chat_id), "caption": caption}
        if buttons:
            fields["reply_markup"] = json.dumps({"inline_keyboard": buttons})
        body, content_type = _multipart(fields, "voice", "pehra.ogg", "audio/ogg", voice)
        return self._call("sendVoice", body, content_type)

    def send_message(self, chat_id, text: str, buttons=None) -> dict:
        fields: dict = {"chat_id": chat_id, "text": text}
        if buttons:
            fields["reply_markup"] = {"inline_keyboard": buttons}
        return self._json("sendMessage", fields)

    def answer_callback(self, callback_id: str, text: str) -> dict:
        fields = {"callback_query_id": callback_id}
        if text:
            fields["text"] = text
        return self._json("answerCallbackQuery", fields)

    def set_webhook(self, url: str, secret: str) -> dict:
        return self._json("setWebhook", {"url": url, "secret_token": secret,
                                         "allowed_updates": ["message", "callback_query"]})

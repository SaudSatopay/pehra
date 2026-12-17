"""The warning, the tap, the reminder and the neighbour. No reply is the normal case,
so nothing here may fail because somebody did not answer, answered twice, or answered late."""

from datetime import datetime, timedelta

import pytest
from pehra.models import IST

from handlers import decide, harvest, send, speak, store, webhook
from handlers.telegram import Bot
from tests.helpers import (
    FROST_NOW,
    Runs,
    add_field,
    seed_memories,
    tap_from,
    telegram_update,
    text_from,
)

FARMER, NEIGHBOUR, STRANGER = 501, 502, 999
SK = "NIGHT#2026-12-13"


def called(world, farmer=True, neighbour=True, until="proof"):
    """A field at Fatehpur, warned on 13 December 2026, with its clips made."""
    seed_memories(world) if until == "proof" else seed_memories(world, until=None)
    field = add_field(world)
    if farmer:
        store.link_chat(world, FARMER, field["id"], "farmer")
    if neighbour:
        store.link_chat(world, NEIGHBOUR, field["id"], "neighbour")
    decide.run(world, harvest.run(world, {"now": FROST_NOW}))
    pk = f"FIELD#{field['id']}"
    speak.run(world, {"pk": pk, "sk": SK})
    world.sfn = Runs(world.sfn)
    return field, pk


def warn(world, pk, step="call", token="token-1", sk=SK, **extra):
    return send.run(world, {"step": step, "pk": pk, "sk": sk, "token": token, **extra})


def tap(world, chat_id, data, now=None):
    return webhook.run(world, telegram_update(world, tap_from(chat_id, data)), now=now)


def say(world, chat_id, text, now=None):
    return webhook.run(world, telegram_update(world, text_from(chat_id, text)), now=now)


def flat(buttons):
    return [button for row in buttons for button in row]


def test_send_voice_then_buttons(world):
    field, pk = called(world)
    assert warn(world, pk)["delivery"] == "telegram"
    [sent] = world.telegram.sent
    record = store.get_night(world, pk, SK)
    clip = world.s3.get_object(Bucket=world.bucket, Key=record["audio"]["message"])["Body"].read()
    assert (sent["method"], sent["chat_id"], sent["voice"]) == ("sendVoice", FARMER, clip)
    assert sent["caption"] == record["message"]["hi"]
    done, cannot, page = flat(sent["buttons"])
    ref = f"F:{field['id']}:2026-12-13"
    assert (done["text"], done["callback_data"]) == ("✓ कर दिया", f"done|{ref}")
    assert (cannot["text"], cannot["callback_data"]) == ("नहीं कर पाऊँगा", f"cannot|{ref}")
    assert page == {"text": "आज की रात देखें",
                    "url": f"https://pehra.example/#/tonight/{field['token']}"}
    assert len(done["callback_data"].encode()) <= 64  # Telegram's limit
    assert (record["delivery"], record["task_token"]) == ("telegram", "token-1")
    assert record["sent_at"]


def test_tap_resumes_the_waiting_run(world):
    field, pk = called(world)
    warn(world, pk)
    reply = tap(world, FARMER, f"done|F:{field['id']}:2026-12-13")
    record = store.get_night(world, pk, SK)
    assert reply["statusCode"] == 200
    assert world.sfn.resumed == [("token-1", {"answer": "done"})]
    assert (record["answer"], record["confirmed_via"]) == ("done", "telegram")
    assert world.telegram.sent[-2]["method"] == "answerCallbackQuery"
    assert "धन्यवाद" in world.telegram.texts(FARMER)[-1]


def test_double_tap_records_once(world):
    field, pk = called(world)
    warn(world, pk)
    data = f"done|F:{field['id']}:2026-12-13"
    tap(world, FARMER, data)
    first = store.get_night(world, pk, SK)
    messages = len(world.telegram.texts(FARMER))
    assert tap(world, FARMER, data)["statusCode"] == 200
    assert tap(world, FARMER, f"cannot|F:{field['id']}:2026-12-13")["statusCode"] == 200
    assert store.get_night(world, pk, SK) == first
    assert len(world.sfn.resumed) == 1
    assert len(world.telegram.texts(FARMER)) == messages  # no second thanks
    assert world.telegram.sent[-1]["text"] == "आपका जवाब पहले ही दर्ज है।"


def test_tap_after_timeout_is_thanked_not_errored(world):
    field, pk = called(world)
    warn(world, pk)
    world.sfn.gone = True  # the wait this button belonged to has already timed out
    reply = tap(world, FARMER, f"done|F:{field['id']}:2026-12-13")
    assert reply["statusCode"] == 200
    assert store.get_night(world, pk, SK)["answer"] == "done"
    assert "धन्यवाद" in world.telegram.texts(FARMER)[-1]


def test_a_tap_after_the_reminder_resumes_the_second_wait(world):
    field, pk = called(world)
    warn(world, pk)
    assert warn(world, pk, step="remind", token="token-2")["delivery"] == "telegram"
    record = store.get_night(world, pk, SK)
    assert record["reminded_at"] and record["task_token"] == "token-2"
    tap(world, FARMER, f"done|F:{field['id']}:2026-12-13")
    assert world.sfn.resumed == [("token-2", {"answer": "done"})]


def test_cannot_is_recorded_and_answered_in_kind(world):
    field, pk = called(world)
    warn(world, pk)
    tap(world, FARMER, f"cannot|F:{field['id']}:2026-12-13")
    assert world.sfn.resumed == [("token-1", {"answer": "cannot"})]
    assert "पड़ोसी" in world.telegram.texts(FARMER)[-1]


def test_webhook_rejects_a_wrong_secret(world):
    field, pk = called(world)
    warn(world, pk)
    update = tap_from(FARMER, f"done|F:{field['id']}:2026-12-13")
    for secret in ("", "guess"):
        reply = webhook.run(world, telegram_update(world, update, secret=secret))
        assert reply["statusCode"] == 403
    assert "answer" not in store.get_night(world, pk, SK)
    assert world.sfn.resumed == []


def test_webhook_refuses_everything_when_no_secret_is_set(world):
    world.webhook_secret = ""
    reply = webhook.run(world, telegram_update(world, text_from(STRANGER, "/demo"), secret=""))
    assert reply["statusCode"] == 403


def test_someone_elses_button_is_refused(world):
    field, pk = called(world)
    warn(world, pk)
    reply = tap(world, STRANGER, f"done|F:{field['id']}:2026-12-13")
    assert reply["statusCode"] == 200
    assert "answer" not in store.get_night(world, pk, SK)
    assert world.sfn.resumed == []
    assert world.telegram.sent[-1]["text"] == "यह बटन किसी और खेत का है।"


@pytest.mark.parametrize("data", ["", "done", "done|", "done|F:nobody:2026-12-13", "x|y|z",
                                  "done|Q:1:2", "frost|F::"])
def test_a_button_pehra_never_made_does_no_harm(world, data):
    called(world)
    assert tap(world, FARMER, data)["statusCode"] == 200
    assert world.sfn.resumed == []


def test_start_link_ties_chat_to_field(world):
    seed_memories(world)
    field = add_field(world)
    say(world, FARMER, f"/start {field['token']}")
    say(world, NEIGHBOUR, f"/start {field['neighbour_token']}")
    linked = store.get_field(world, field["id"])
    assert (linked["chat_id"], linked["neighbour_chat_id"]) == (FARMER, NEIGHBOUR)
    assert "रामलाल" in world.telegram.texts(FARMER)[0]
    assert "श्यामलाल" in world.telegram.texts(NEIGHBOUR)[0]


def test_a_linked_field_is_not_taken_by_another_chat(world):
    # The link is in the page's address, which a farmer may forward. Whoever holds it can
    # read the page, but must not move the field's warnings to their own phone.
    seed_memories(world)
    field = add_field(world)
    say(world, FARMER, f"/start {field['token']}")
    say(world, STRANGER, f"/start {field['token']}")
    assert store.get_field(world, field["id"])["chat_id"] == FARMER
    assert "पहले से" in world.telegram.texts(STRANGER)[0]
    say(world, FARMER, f"/start {field['token']}")  # the same phone again is welcome
    assert store.get_field(world, field["id"])["chat_id"] == FARMER
    assert "रामलाल" in world.telegram.texts(FARMER)[-1]


def test_an_unknown_link_and_a_bare_start_are_answered_politely(world):
    say(world, STRANGER, "/start not-a-real-link")
    say(world, STRANGER, "/start")
    say(world, STRANGER, "hello?")
    first, second, third = world.telegram.texts(STRANGER)
    assert "कड़ी" in first and "/demo" in second and "/demo" in third
    assert store.list_fields(world) == []


def test_unlinked_farmer_gets_page_only_delivery(world):
    field, pk = called(world, farmer=False)
    assert warn(world, pk)["delivery"] == "page_only"
    record = store.get_night(world, pk, SK)
    assert world.telegram.sent == []
    assert (record["delivery"], record["task_token"]) == ("page_only", "token-1")


def test_neighbour_is_told_by_voice_with_the_farmers_name(world):
    field, pk = called(world)
    result = send.run(world, {"step": "neighbour", "pk": pk, "sk": SK})
    [sent] = world.telegram.sent
    record = store.get_night(world, pk, SK)
    assert result["told"] is True and record["neighbour_told_at"]
    assert (sent["method"], sent["chat_id"]) == ("sendVoice", NEIGHBOUR)
    assert "रामलाल" in sent["caption"] and "श्यामलाल" in sent["caption"]
    assert flat(sent["buttons"]) == []  # nothing for the neighbour to confirm


def test_unlinked_neighbour_falls_to_helper(world):
    field, pk = called(world, neighbour=False)
    result = send.run(world, {"step": "neighbour", "pk": pk, "sk": SK})
    assert result["told"] is False
    assert world.telegram.sent == []
    assert store.get_night(world, pk, SK)["needs_helper"] is True


def test_neighbour_is_not_told_once_the_farmer_has_answered_done(world):
    field, pk = called(world)
    warn(world, pk)
    tap(world, FARMER, f"done|F:{field['id']}:2026-12-13")
    before = len(world.telegram.sent)
    assert send.run(world, {"step": "neighbour", "pk": pk, "sk": SK})["told"] is False
    assert len(world.telegram.sent) == before


def test_a_page_confirmation_before_sending_resumes_at_once(world):
    field, pk = called(world)
    store.update_night(world, pk, SK, answer="done", confirmed_via="page")
    assert warn(world, pk)["delivery"] == "skipped"
    assert world.telegram.sent == []
    assert world.sfn.resumed == [("token-1", {"answer": "done"})]


def test_telegram_being_down_does_not_break_the_run(world):
    field, pk = called(world)
    world.telegram.fail = True
    assert warn(world, pk)["delivery"] == "failed"
    record = store.get_night(world, pk, SK)
    assert (record["delivery"], record["task_token"]) == ("failed", "token-1")
    assert send.run(world, {"step": "neighbour", "pk": pk, "sk": SK})["told"] is False
    assert store.get_night(world, pk, SK)["needs_helper"] is True


def test_heads_up_is_sent_without_confirm_buttons(world):
    field, pk = called(world, until="everything")  # today's memory: a heads-up
    record = store.get_night(world, pk, SK)
    assert record["state"] == "HEADS_UP"
    assert send.run(world, {"step": "call", "pk": pk, "sk": SK})["delivery"] == "telegram"
    [sent] = world.telegram.sent
    assert [button["text"] for button in flat(sent["buttons"])] == ["आज की रात देखें"]
    assert "task_token" not in store.get_night(world, pk, SK)


def test_a_missing_record_is_skipped_not_raised(world):
    assert send.run(world, {"step": "call", "pk": "FIELD#gone", "sk": SK})["delivery"] == "skipped"
    assert send.run(world, {"step": "neighbour", "pk": "FIELD#gone", "sk": SK})["told"] is False


# Practice: a recorded night, for whoever sends /demo.

NOW = datetime(2026, 12, 18, 11, 0, tzinfo=IST)


def practise(world, chat=STRANGER, now=NOW):
    import seed
    if not store.practice_runs(world):
        seed.seed(world)
    return say(world, chat, "/demo", now=now)


def test_demo_command_starts_one_practice_run(world):
    practise(world)
    [run] = store.practice_runs(world)
    assert (run["pk"], run["chat_id"], run["state"]) == (f"PRACTICE#{STRANGER}", STRANGER, "CALL")
    assert run["started_at"] == "2026-12-18T11:00:00+05:30"
    assert "अभ्यास शुरू" in world.telegram.texts(STRANGER)[0]
    assert "Practice started" in world.telegram.texts(STRANGER)[0]


def test_demo_is_rate_limited(world):
    practise(world)
    practise(world, now=NOW + timedelta(minutes=9))
    assert len(store.practice_runs(world)) == 1
    assert "दस मिनट" in world.telegram.texts(STRANGER)[-1]
    practise(world, now=NOW + timedelta(minutes=11))
    assert store.get_night(world, f"PRACTICE#{STRANGER}",
                           "NIGHT#fatehpur-2026-12-13")["started_at"] == "2026-12-18T11:11:00+05:30"


def test_demo_has_a_daily_cap_for_everyone(world):
    world.daily_practice_cap = 2
    for chat in (1, 2, 3):
        practise(world, chat=chat)
    assert len(store.practice_runs(world)) == 2
    assert "कल फिर" in world.telegram.texts(3)[-1]
    practise(world, chat=3, now=NOW + timedelta(days=1))
    assert len(store.practice_runs(world)) == 3


def test_practice_messages_carry_the_label(world):
    practise(world)
    pk, sk = f"PRACTICE#{STRANGER}", "NIGHT#fatehpur-2026-12-13"
    speak.run(world, {"pk": pk, "sk": sk})
    world.sfn = Runs(world.sfn)
    for step in ("call", "remind", "neighbour", "close"):
        send.run(world, {"step": step, "pk": pk, "sk": sk, "token": f"token-{step}"})
    texts = world.telegram.texts(STRANGER)
    assert len(texts) == 5  # the start note, the call, the reminder, the neighbour's, the ending
    for text in texts[1:]:
        assert "RECORDED" in text and "13 Dec 2026" in text and "अभ्यास" in text
        assert len(text) <= 1024  # Telegram's caption limit; Hindi and English together
    assert "0.1°C" in texts[-1] and "Frost came" in texts[-1]
    assert "Frost is likely" in texts[1]  # a visitor may not read Hindi


def test_a_practice_tap_answers_the_visitors_own_run(world):
    practise(world)
    pk, sk = f"PRACTICE#{STRANGER}", "NIGHT#fatehpur-2026-12-13"
    speak.run(world, {"pk": pk, "sk": sk})
    world.sfn = Runs(world.sfn)
    send.run(world, {"step": "call", "pk": pk, "sk": sk, "token": "token-1"})
    [call] = [m for m in world.telegram.sent if m["method"] == "sendVoice"]
    done = flat(call["buttons"])[0]
    assert done["callback_data"] == "done|P:fatehpur-2026-12-13"
    tap(world, STRANGER, done["callback_data"])
    assert world.sfn.resumed == [("token-1", {"answer": "done"})]
    tap(world, 12345, done["callback_data"])  # someone else forwards the button
    assert len(world.sfn.resumed) == 1


# The thin client that talks to Telegram.

def test_bot_posts_voice_as_a_file_and_buttons_as_a_keyboard():
    posted = []

    def post(url, body, headers):
        posted.append((url, body, headers))
        return b'{"ok": true, "result": {"message_id": 3}}'

    bot = Bot("123:secret-token", post=post)
    bot.send_voice(501, b"OggS-sound", "पाला", [[{"text": "✓", "callback_data": "done|F:a:b"}]])
    url, body, headers = posted[0]
    assert url == "https://api.telegram.org/bot123:secret-token/sendVoice"
    assert headers["Content-Type"].startswith("multipart/form-data; boundary=")
    assert b'name="voice"; filename="pehra.ogg"' in body and b"OggS-sound" in body
    assert b"audio/ogg" in body and "पाला".encode() in body
    assert b'"inline_keyboard": [[{"text": "\\u2713", "callback_data": "done|F:a:b"}]]' in body


def test_bot_error_does_not_leak_the_token():
    def post(url, body, headers):
        return b'{"ok": false, "description": "Forbidden: bot was blocked by the user"}'

    bot = Bot("123:secret-token", post=post)
    with pytest.raises(OSError) as failure:
        bot.send_message(501, "hello")
    assert "blocked" in str(failure.value) and "secret-token" not in str(failure.value)

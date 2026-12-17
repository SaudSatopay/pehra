"""The web app's API: the farmer's page by personal link, the helper's register by key,
a public register of invented fields and practice runs, and enrolment."""

import json

from handlers import decide, harvest, store
from tests.helpers import (
    FROST_NOW,
    add_field,
    http,
    live_payload,
    seed_memories,
    tap_from,
    telegram_update,
)
from tests.test_telegram_loop import Runs

EVENING = "2026-12-14T19:00:00+05:30"
NIGHT_13 = "2026-12-13T19:00:00+05:30"
MORNING_14 = "2026-12-14T08:00:00+05:30"
KEY = "helper-key-for-tests"


def watched(world, *fields, fetch=None):
    """Fields decided on the evening of 13 December 2026, Fatehpur's frost night."""
    seed_memories(world)
    made = [add_field(world, **over) for over in (fields or ({},))]
    if fetch:
        world.fetch = fetch
    decide.run(world, harvest.run(world, {"now": FROST_NOW}))
    world.sfn = Runs(world.sfn)
    return made


def night(world, field, evening="2026-12-13"):
    return store.get_night(world, f"FIELD#{field['id']}", f"NIGHT#{evening}")


def test_unknown_token_is_404_without_detail(world):
    watched(world)
    for method, path, body in (("GET", "/tonight/nope", None),
                               ("POST", "/tonight/nope/confirm", {"answer": "done"}),
                               ("POST", "/tonight/nope/morning", {"frost": True})):
        assert http(world, method, path, body, now=NIGHT_13) == (404, {"error": "not found"})


def test_the_page_shows_tonight_for_its_farmer(world):
    [field] = watched(world)
    store.update_night(world, f"FIELD#{field['id']}", "NIGHT#2026-12-13",
                       audio={"message_mp3": "voice/abc.mp3"}, task_token="secret-task-token")
    status, page = http(world, "GET", f"/tonight/{field['token']}", now=NIGHT_13)
    assert status == 200 and page["role"] == "farmer"
    assert page["field"] == {"name": "रामलाल", "name_en": "Ramlal", "crop": "vegetable",
                             "label": "LIVE"}
    tonight = page["night"]
    assert (tonight["evening"], tonight["state"], tonight["low"]) == ("2026-12-13", "CALL", 1)
    assert tonight["advice"] and "पाला" in tonight["message"]["hi"]
    assert "voice/abc.mp3" in tonight["audio"]
    assert tonight["why"][-1]["rule"] == "band" and tonight["answer"] is None
    assert [n["evening"] for n in page["week"]] == ["2026-12-13"]
    text = json.dumps(page)
    for secret in ("secret-task-token", field["neighbour_token"], "chat_id", "task_token"):
        assert secret not in text


def test_opening_the_page_is_counted_once(world):
    [field] = watched(world)
    http(world, "GET", f"/tonight/{field['token']}", now=NIGHT_13)
    first = night(world, field)["opened_at"]
    http(world, "GET", f"/tonight/{field['token']}", now="2026-12-13T21:00:00+05:30")
    assert first == night(world, field)["opened_at"] == "2026-12-13T19:00:00+05:30"


def test_a_neighbour_opening_the_page_is_not_counted_as_the_farmer(world):
    [field] = watched(world)
    status, page = http(world, "GET", f"/tonight/{field['neighbour_token']}", now=NIGHT_13)
    assert status == 200 and page["role"] == "neighbour"
    assert "opened_at" not in night(world, field)


def test_confirm_from_page_and_from_telegram_agree(world):
    first, second = watched(world, {}, {"name": "गुरमीत", "name_en": "Gurmeet"})
    for field, token in ((first, "token-a"), (second, "token-b")):
        store.update_night(world, f"FIELD#{field['id']}", "NIGHT#2026-12-13", task_token=token)
        store.link_chat(world, 600 + len(token), field["id"], "farmer")

    # The page first, then Telegram.
    assert http(world, "POST", f"/tonight/{first['token']}/confirm", {"answer": "done"},
                now=NIGHT_13) == (200, {"answer": "done", "already": False})
    from handlers import webhook
    chat = store.get_field(world, first["id"])["chat_id"]
    webhook.run(world, telegram_update(world, tap_from(chat, f"done|F:{first['id']}:2026-12-13")))
    assert world.telegram.sent[-1]["text"] == "आपका जवाब पहले ही दर्ज है।"
    assert night(world, first)["confirmed_via"] == "page"

    # Telegram first, then the page.
    chat = store.get_field(world, second["id"])["chat_id"]
    webhook.run(world, telegram_update(world, tap_from(chat, f"done|F:{second['id']}:2026-12-13")))
    assert http(world, "POST", f"/tonight/{second['token']}/confirm", {"answer": "cannot"},
                now=NIGHT_13) == (200, {"answer": "done", "already": True})
    status, page = http(world, "GET", f"/tonight/{second['token']}", now=NIGHT_13)
    assert page["night"]["answer"] == "done"

    assert world.sfn.resumed == [("token-a", {"answer": "done"}), ("token-b", {"answer": "done"})]


def test_a_neighbour_can_confirm_from_the_page(world):
    [field] = watched(world)
    status, reply = http(world, "POST", f"/tonight/{field['neighbour_token']}/confirm",
                         {"answer": "done"}, now=NIGHT_13)
    assert (status, reply["answer"]) == (200, "done")
    assert night(world, field)["confirmed_by"] == "neighbour"


def test_confirm_needs_a_call_and_a_known_answer(world):
    [field] = watched(world, {"crop": "mustard", "sown": "after_diwali"})  # a quiet night
    assert night(world, field)["state"] == "QUIET"
    assert http(world, "POST", f"/tonight/{field['token']}/confirm", {"answer": "done"},
                now=NIGHT_13) == (409, {"error": "nothing to confirm tonight"})
    [called] = watched(world)
    for body in ({"answer": "maybe"}, {}, "not json"):
        status, reply = http(world, "POST", f"/tonight/{called['token']}/confirm", body,
                             now=NIGHT_13)
        assert status == 400 and "answer" in reply["error"]
    assert "answer" not in night(world, called)


def test_morning_answer_sets_outcome(world):
    [field] = watched(world)
    status, page = http(world, "GET", f"/tonight/{field['token']}", now=MORNING_14)
    assert page["morning"] == {"evening": "2026-12-13", "answered": False}
    assert http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": True},
                now=MORNING_14) == (200, {"outcome": "hit", "already": False})
    record = night(world, field)
    assert (record["morning_answer"], record["truth"], record["outcome"]) == ("frost", "farmer", "hit")
    assert http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": False},
                now=MORNING_14) == (200, {"outcome": "hit", "already": True})
    assert http(world, "GET", f"/tonight/{field['token']}", now=MORNING_14)[1]["morning"] == {
        "evening": "2026-12-13", "answered": True}


def test_a_morning_answer_needs_a_night_to_answer_for(world):
    [field] = watched(world)
    assert http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": True},
                now="2026-12-16T08:00:00+05:30") == (409, {"error": "no night to answer for"})
    status, reply = http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": "yes"},
                         now=MORNING_14)
    assert status == 400


def test_helper_routes_need_the_key(world):
    watched(world)
    for key in (None, "", "wrong"):
        assert http(world, "GET", "/register", key=key, now=NIGHT_13)[0] == 401
        assert http(world, "POST", "/fields", {"name": "x", "lat": 28, "lon": 75,
                                               "crop": "mustard"}, key=key)[0] == 401
    assert http(world, "GET", "/register", key=KEY, now=NIGHT_13)[0] == 200
    world.helper_key = ""
    assert http(world, "GET", "/register", key="", now=NIGHT_13)[0] == 401


def test_register_groups(world):
    def fetch(url):
        if "latitude=29.50" in url:
            raise OSError("no forecast for this cell")
        return live_payload()

    confirmed, silent, careful, quiet, stale = watched(
        world,
        {"name": "क", "name_en": "Confirmed"},
        {"name": "ख", "name_en": "Silent"},
        {"name": "ग", "name_en": "Careful", "crop": "mustard", "sown": "before_dussehra"},
        {"name": "घ", "name_en": "Quiet", "crop": "mustard", "sown": "after_diwali"},
        {"name": "ङ", "name_en": "Stale", "lat": 29.5, "lon": 75.5, "place_id": None},
        fetch=fetch)
    store.link_chat(world, 701, confirmed["id"], "farmer")
    http(world, "POST", f"/tonight/{confirmed['token']}/confirm", {"answer": "done"}, now=NIGHT_13)
    status, register = http(world, "GET", "/register", key=KEY, now=NIGHT_13)
    assert status == 200 and register["evening"] == "2026-12-13"
    groups = {name: [row["name_en"] for row in rows] for name, rows in register["groups"].items()}
    assert groups == {"confirmed": ["Confirmed"], "no_reply": ["Silent"], "heads_up": ["Careful"],
                      "quiet": ["Quiet"], "no_data": ["Stale"]}
    row = register["groups"]["no_reply"][0]
    assert row["linked"] is False and row["state"] == "CALL" and row["why"][-1]["rule"] == "band"
    assert register["groups"]["confirmed"][0]["linked"] is True
    assert register["scoreboard"]["LIVE"]["calls"] == 2
    assert register["scoreboard"]["LIVE"]["confirmed"] == 1


def test_register_can_show_another_evening(world):
    watched(world)
    status, register = http(world, "GET", "/register", key=KEY, now=EVENING,
                            query="evening=2026-12-13")
    assert register["evening"] == "2026-12-13" and register["groups"]["no_reply"]
    assert http(world, "GET", "/register", key=KEY, now=EVENING, query="evening=soon")[0] == 400


def test_public_register_shows_no_live_field(world):
    import seed
    seed.seed(world)
    [hidden] = watched(world, {"name": "छुपा", "name_en": "Hidden"})
    decide.practice(world, 987654321, "fatehpur-2026-12-13",
                    __import__("datetime").datetime.fromisoformat("2026-12-13T20:00:00+05:30"))
    status, public = http(world, "GET", "/register/public", now=NIGHT_13)
    text = json.dumps(public, ensure_ascii=False)
    assert status == 200
    assert "Hidden" not in text and "छुपा" not in text and hidden["id"] not in text
    assert hidden["token"] not in text and "987654321" not in text
    rows = [row for group in public["groups"].values() for row in group]
    assert len(rows) == 8 and {row["label"] for row in rows} == {"SIMULATED"}
    [practice] = public["practice"]
    assert practice["night"] == "fatehpur-2026-12-13" and practice["state"] == "CALL"
    assert set(public["scoreboard"]) == {"SIMULATED"}


def test_enrolment_makes_a_live_field_with_its_links(world):
    status, made = http(world, "POST", "/fields", {
        "name": "सुरेश", "name_en": "Suresh", "lat": 28.01, "lon": 74.99, "crop": "mustard",
        "sown": "dussehra_diwali", "low_lying": True, "neighbour_name": "महेश"}, key=KEY)
    assert status == 201
    field = store.get_field(world, made["id"])
    assert field["label"] == "LIVE" and field["low_lying"] is True
    assert made == {
        "id": field["id"],
        "page": f"https://pehra.example/#/tonight/{field['token']}",
        "telegram": f"https://t.me/PehraTestBot?start={field['token']}",
        "neighbour_telegram": f"https://t.me/PehraTestBot?start={field['neighbour_token']}",
    }


def test_enrolment_refuses_what_pehra_cannot_watch(world):
    for body in ({"name": "x", "lat": 28, "lon": 75, "crop": "rice"},
                 {"name": "x", "lat": 200, "lon": 75, "crop": "mustard"},
                 {"name": "x", "lat": "north", "lon": 75, "crop": "mustard"},
                 {"name": "x", "lat": 28, "lon": 75, "crop": "mustard", "sown": "yesterday"},
                 {"lat": 28, "lon": 75, "crop": "mustard"},
                 {"name": "  ", "lat": 28, "lon": 75, "crop": "mustard"}):
        status, reply = http(world, "POST", "/fields", body, key=KEY)
        assert status == 400 and reply["error"], body
    assert store.list_fields(world) == []


def test_live_score_counts_live_fields_only(world):
    import seed
    seed.seed(world)
    [field] = watched(world)
    for seeded in store.list_fields(world):
        if seeded["label"] == "SIMULATED":
            http(world, "POST", f"/tonight/{seeded['token']}/morning", {"frost": True},
                 now=MORNING_14)
    http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": False}, now=MORNING_14)
    status, proof = http(world, "GET", "/proof", now=MORNING_14)
    assert status == 200
    assert proof["live"] == {"since": "2026-12-13", "nights": 1,
                             "counts": {"false_alarm": 1}}


def test_the_morning_question_waits_for_the_night_to_end(world):
    # At half past midnight the frost night is still on: the page must keep the warning,
    # and an answer about the morning must not be taken yet.
    [field] = watched(world)
    after_midnight = "2026-12-14T00:30:00+05:30"
    status, page = http(world, "GET", f"/tonight/{field['token']}", now=after_midnight)
    assert status == 200
    assert page["night"]["evening"] == "2026-12-13" and page["night"]["state"] == "CALL"
    assert page["morning"] is None
    status, reply = http(world, "POST", f"/tonight/{field['token']}/morning", {"frost": False},
                         now=after_midnight)
    assert status == 409
    record = night(world, field)
    assert "morning_answer" not in record and "outcome" not in record
    status, page = http(world, "GET", f"/tonight/{field['token']}", now="2026-12-14T07:59:00+05:30")
    assert page["morning"] is None
    status, page = http(world, "GET", f"/tonight/{field['token']}", now=MORNING_14)
    assert page["morning"] == {"evening": "2026-12-13", "answered": False}


def test_voice_links_name_the_buckets_region(world):
    # A bucket only hours old answers the global address with a redirect, which a page's
    # download (and its signature) does not survive. The demo happens in that first day.
    from handlers.world import s3_client

    link = s3_client("ap-south-1").generate_presigned_url(
        "get_object", Params={"Bucket": "pehra-voice", "Key": "voice/a.mp3"}, ExpiresIn=60)
    assert link.startswith("https://pehra-voice.s3.ap-south-1.amazonaws.com/voice/a.mp3?")
    assert "X-Amz-Signature=" in link

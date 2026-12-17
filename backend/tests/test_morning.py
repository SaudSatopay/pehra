"""8:30 AM: grade last night and ask the farmers who were warned whether frost fell.
The truth is a farmer's answer or a thermometer, never Pehra's own estimate."""

from handlers import store, verdict, webhook
from tests.helpers import tap_from, telegram_update
from tests.test_api import night, watched

MORNING = "2026-12-14T08:30:00+05:30"


def test_no_answer_and_no_station_is_unknown(world):
    [field] = watched(world)
    assert night(world, field)["estimate"]["mean"] < 2  # Pehra's own estimate says frost
    result = verdict.run(world, {"now": MORNING})
    assert result["evening"] == "2026-12-13" and result["outcomes"] == {"unknown": 1}
    record = night(world, field)
    assert record["outcome"] == "unknown" and record.get("truth") is None


def test_a_station_reading_grades_the_night(world):
    [field] = watched(world)
    verdict.run(world, {"now": MORNING, "readings": {"fatehpur": 0.1}})
    record = night(world, field)
    assert (record["outcome"], record["truth"], record["reading"]) == ("hit", "station", 0.1)


def test_the_farmers_answer_outranks_the_station(world):
    [field] = watched(world)
    store.update_night(world, f"FIELD#{field['id']}", "NIGHT#2026-12-13",
                       morning_answer="clear", truth="farmer", outcome="false_alarm")
    verdict.run(world, {"now": MORNING, "readings": {"fatehpur": 0.1}})
    assert night(world, field)["outcome"] == "false_alarm"


def test_verdict_runs_on_india_time_under_utc(world):
    [field] = watched(world)
    assert verdict.run(world, {"now": "2026-12-14T03:00:00+00:00"})["evening"] == "2026-12-13"


def test_morning_question_goes_to_warned_farmers_only(world):
    warned, unlinked, quiet = watched(
        world, {}, {"name": "ख", "name_en": "Unlinked"},
        {"name": "ग", "crop": "mustard", "sown": "after_diwali"})
    store.link_chat(world, 801, warned["id"], "farmer")
    store.link_chat(world, 803, quiet["id"], "farmer")
    assert verdict.run(world, {"now": MORNING})["asked"] == 1
    [sent] = world.telegram.sent
    assert (sent["method"], sent["chat_id"]) == ("sendVoice", 801)
    assert "सुबह खेत में पाला था?" in sent["caption"]
    frost, clear = [button for row in sent["buttons"] for button in row]
    assert frost == {"text": "हाँ, पाला था", "callback_data": f"frost|F:{warned['id']}:2026-12-13"}
    assert clear["callback_data"] == f"clear|F:{warned['id']}:2026-12-13"
    assert night(world, warned)["asked_at"] == MORNING
    assert verdict.run(world, {"now": "2026-12-14T09:00:00+05:30"})["asked"] == 0


def test_a_morning_tap_sets_the_outcome_once(world):
    [field] = watched(world)
    store.link_chat(world, 801, field["id"], "farmer")
    verdict.run(world, {"now": MORNING})
    data = f"frost|F:{field['id']}:2026-12-13"
    webhook.run(world, telegram_update(world, tap_from(801, data)))
    record = night(world, field)
    assert (record["morning_answer"], record["outcome"], record["truth"]) == ("frost", "hit", "farmer")
    assert "धन्यवाद" in world.telegram.texts(801)[-1]
    webhook.run(world, telegram_update(world, tap_from(801, f"clear|F:{field['id']}:2026-12-13")))
    assert night(world, field)["outcome"] == "hit"
    assert world.telegram.sent[-1]["text"] == "आपका जवाब पहले ही दर्ज है।"


def test_practice_runs_are_never_graded(world):
    import datetime

    import seed
    from handlers import decide
    seed.seed(world)
    decide.practice(world, 4242, "fatehpur-2026-12-13",
                    datetime.datetime.fromisoformat("2026-12-13T20:00:00+05:30"))
    verdict.run(world, {"now": MORNING})
    assert "outcome" not in store.get_night(world, "PRACTICE#4242", "NIGHT#fatehpur-2026-12-13")

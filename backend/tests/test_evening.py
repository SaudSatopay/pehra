"""The evening watch: fetch the forecast, keep it unchanged, decide for every field,
start one confirmation run per warned field. Decisions are the engine's, not ours."""

import json
from datetime import date

from pehra import live

from handlers import decide, harvest, store
from tests.helpers import (
    FROST_NOW,
    add_field,
    executions,
    live_payload,
    seed_memories,
)


def evening_watch(world, now=FROST_NOW, **extra) -> dict:
    return decide.run(world, {**harvest.run(world, {"now": now}), **extra})


def night_of(world, field, evening="2026-12-13") -> dict:
    return store.get_night(world, f"FIELD#{field['id']}", f"NIGHT#{evening}")


def test_snapshot_is_stored_unchanged(world):
    field = add_field(world)
    result = harvest.run(world, {"now": FROST_NOW})
    key = harvest.snapshot_key("2026-12-13", harvest.cell(field))
    assert result["fetched"] == [harvest.cell(field)] and result["failed"] == []
    stored = world.s3.get_object(Bucket=world.bucket, Key=key)
    assert stored["Body"].read() == live_payload()
    assert stored["Metadata"]["fetched-at"] == FROST_NOW


def test_two_fields_in_one_cell_cost_one_fetch(world):
    add_field(world), add_field(world, name="गुरमीत", crop="mustard")
    asked = []
    world.fetch = lambda url: asked.append(url) or live_payload()
    harvest.run(world, {"now": FROST_NOW})
    assert len(asked) == 1
    assert "latitude=27.99" in asked[0] and "timezone=Asia%2FKolkata" in asked[0]


def test_fetch_failure_marks_every_field_stale(world):
    seed_memories(world)
    fields = [add_field(world), add_field(world, place_id="churu", name="भंवरलाल")]

    def down(url):
        raise OSError("the forecast service did not answer")

    world.fetch = down
    result = evening_watch(world)
    assert result["states"] == {"STALE": 2}
    for field in fields:
        record = night_of(world, field)
        assert record["state"] == "STALE"
        assert record["advice"] == [] and record["message"] is None
        assert "no forecast arrived" in record["trace"][0]["en"]
    assert executions(world) == []


def test_a_reply_that_is_not_a_forecast_counts_as_no_forecast(world):
    seed_memories(world)
    field = add_field(world)
    world.fetch = lambda url: b'{"error": true, "reason": "too many requests"}'
    evening_watch(world)
    assert night_of(world, field)["state"] == "STALE"


def test_tonight_is_india_date_under_utc(world):
    """12:30 PM in India is 07:00 UTC. A clock read in UTC would call it yesterday's night."""
    seed_memories(world)
    field = add_field(world)
    result = evening_watch(world, now="2026-12-14T07:00:00+00:00")
    assert result["evening"] == "2026-12-14"
    assert night_of(world, field, "2026-12-14") is not None
    listed = world.s3.list_objects_v2(Bucket=world.bucket, Prefix="snapshots/2026-12-14/")
    assert listed["KeyCount"] == 1


def test_call_starts_one_run_per_field(world):
    seed_memories(world)
    first, second = add_field(world), add_field(world, name="गुरमीत", name_en="Gurmeet")
    result = evening_watch(world)
    assert result["states"] == {"CALL": 2}
    runs = sorted(executions(world), key=lambda r: r["pk"])
    assert [r["pk"] for r in runs] == sorted(f"FIELD#{f['id']}" for f in (first, second))
    assert all(r == {"pk": r["pk"], "sk": "NIGHT#2026-12-13", "kind": "call",
                     "wait_seconds": 3600, "practice": False} for r in runs)


def test_the_record_holds_the_engines_decision_and_words(world):
    seed_memories(world)
    field = add_field(world)
    evening_watch(world)
    record = night_of(world, field)
    assert (record["state"], record["probability"], record["threshold"]) == ("CALL", 0.616, 2)
    assert record["estimate"]["forecast_min"] == 7.9
    assert [line["rule"] for line in record["trace"]][-1] == "band"
    assert "Fatehpur" in record["trace"][2]["en"]
    assert record["advice"] and "पाला" in record["message"]["hi"]
    assert record["message"]["ssml"].startswith("<speak>")
    assert record["label"] == "LIVE" and record["delivery"] == "pending"
    assert record["execution_arn"].startswith("arn:aws:states:")


def test_a_call_carries_the_words_for_what_may_follow(world):
    """The neighbour's message, the thanks and the "cannot" reply are the engine's words too."""
    seed_memories(world)
    field = add_field(world)
    evening_watch(world)
    follow = night_of(world, field)["follow"]
    assert set(follow) == {"neighbour", "thanks", "cannot"}
    assert "श्यामलाल" in follow["neighbour"]["hi"] and "रामलाल" in follow["neighbour"]["hi"]
    assert follow["neighbour"]["ssml"].startswith("<speak>")
    assert "Ramlal" not in follow["thanks"]["hi"] and "धन्यवाद" in follow["thanks"]["hi"]
    assert "सुबह खेत में पाला था?" in night_of(world, field)["morning"]["hi"]


def test_a_quiet_night_is_recorded_and_starts_nothing(world):
    """The evening of 5 January 2026 at Fatehpur: a fog night the engine keeps quiet about."""
    seed_memories(world)
    field = add_field(world)
    world.fetch = lambda url: live_payload("fatehpur", date(2026, 1, 5))
    result = evening_watch(world, now="2026-01-05T16:30:00+05:30")
    record = night_of(world, field, "2026-01-05")
    assert result["states"] == {"QUIET": 1} and record["state"] == "QUIET"
    assert record["message"] is None and record["delivery"] == "none"
    assert record["morning"] is None  # nobody is asked about a night Pehra kept quiet about
    assert executions(world) == []


def test_the_live_memory_learns_from_every_reading(world):
    """With 2026's readings in, Fatehpur's gap is smaller: the same evening is a heads-up.
    A heads-up still starts a run, which speaks once and does not wait for a tap."""
    seed_memories(world, until=None)
    field = add_field(world)
    result = evening_watch(world)
    assert result["states"] == {"HEADS_UP": 1}
    assert night_of(world, field)["message"]["kind"] == "heads_up"
    assert [run["kind"] for run in executions(world)] == ["heads_up"]


def test_a_second_frost_night_says_so_and_skips_watering_if_done(world):
    """13 and 14 December 2026 were both called at Fatehpur. The farmer watered on the 13th."""
    seed_memories(world)
    field = add_field(world)
    evening_watch(world)
    store.update_night(world, f"FIELD#{field['id']}", "NIGHT#2026-12-13", answer="done")
    world.fetch = lambda url: live_payload("fatehpur", date(2026, 12, 14))
    evening_watch(world, now="2026-12-14T16:30:00+05:30")
    first, second = night_of(world, field), night_of(world, field, "2026-12-14")
    assert (first["message"]["kind"], second["message"]["kind"]) == ("call", "repeat")
    assert "water_evening" in first["advice"] and "water_evening" not in second["advice"]
    assert "फिर" in second["message"]["hi"]  # "again"


def test_rerun_same_evening_is_idempotent(world):
    seed_memories(world)
    field = add_field(world)
    evening_watch(world)
    before = night_of(world, field)
    again = evening_watch(world, now="2026-12-13T16:45:00+05:30")
    assert again["states"] == {} and again["already"] == 1
    assert night_of(world, field) == before
    assert len(executions(world)) == 1


def test_a_field_far_from_any_measured_place_is_marked_learning(world):
    seed_memories(world)
    field = add_field(world, lat=22.0, lon=79.0, place_id=None)
    evening_watch(world)
    record = night_of(world, field)
    assert record["learning"] is True
    assert record["state"] != "CALL"  # the raw forecast is 7.9, far above the danger point


def test_practice_run_uses_recorded_snapshot(world):
    night_id = "fatehpur-2026-12-13"
    world.s3.put_object(Bucket=world.bucket, Key=f"recorded/{night_id}.json",
                        Body=json.dumps(live.practice_bundle(night_id)).encode())
    world.fetch = lambda url: (_ for _ in ()).throw(AssertionError("a practice run fetched"))
    result = decide.run(world, {"practice": True, "night_id": night_id, "chat_id": 4242,
                                "now": "2026-12-18T11:00:00+05:30"})
    record = store.get_night(world, "PRACTICE#4242", f"NIGHT#{night_id}")
    assert result["states"] == {"CALL": 1}
    assert record["decided_at"] == "2026-12-13T16:30:00+05:30"  # the clock is that evening's
    assert record["label"] == "RECORDED" and record["practice"] is True
    assert record["started_at"] == "2026-12-18T11:00:00+05:30"
    assert record["reading"]["minimum_c"] == 0.1
    assert executions(world) == [{"pk": "PRACTICE#4242", "sk": f"NIGHT#{night_id}",
                                  "kind": "call", "wait_seconds": 60, "practice": True}]


def test_practice_never_writes_a_real_field(world):
    seed_memories(world)
    field = add_field(world)
    night_id = "fatehpur-2026-12-13"
    world.s3.put_object(Bucket=world.bucket, Key=f"recorded/{night_id}.json",
                        Body=json.dumps(live.practice_bundle(night_id)).encode())
    before = world.table.scan()["Items"]
    decide.run(world, {"practice": True, "night_id": night_id, "chat_id": 4242})
    after = world.table.scan()["Items"]
    added = [i for i in after if i not in before]
    assert [i["pk"] for i in added] == ["PRACTICE#4242"]
    assert store.get_field(world, field["id"]) == {**field, **store.field_keys(field["id"])}


def test_a_broken_forecast_spoils_only_its_own_field(world):
    seed_memories(world)
    good = add_field(world, place_id="churu", name="भंवरलाल")
    bad = add_field(world)
    broken_cell = f"latitude={bad['lat']:.2f}"
    world.fetch = lambda url: (b'{"hourly": {"temperature_2m": [1.0]}}' if broken_cell in url
                               else live_payload())
    evening_watch(world)
    assert night_of(world, bad)["state"] == "STALE"
    assert night_of(world, good)["state"] != "STALE"


def test_a_run_already_started_is_not_an_error(world):
    seed_memories(world)
    field = add_field(world)
    evening_watch(world)
    # As if the first decide had started the run but died before writing its name down, and
    # the run (a heads-up, say) has since finished: AWS then refuses the same name again.
    [listed] = world.sfn.list_executions(stateMachineArn=world.machine_arn)["executions"]
    world.sfn.stop_execution(executionArn=listed["executionArn"])
    world.table.update_item(Key={"pk": f"FIELD#{field['id']}", "sk": "NIGHT#2026-12-13"},
                            UpdateExpression="REMOVE execution_arn")
    evening_watch(world)
    assert len(executions(world)) == 1
    assert night_of(world, field)["execution_arn"]


def test_a_slow_forecast_service_is_tried_again_then_given_up_in_time(world):
    seed_memories(world)
    fields = [add_field(world), add_field(world, place_id="churu", name="भंवरलाल")]
    tries = []

    def flaky(url):
        tries.append(url)
        if len(tries) == 1:
            raise TimeoutError("the first try timed out")
        return live_payload()

    world.fetch = flaky
    left = iter([100_000, 100_000, 10_000])  # time left before each try
    result = harvest.run(world, {"now": FROST_NOW}, remaining_ms=lambda: next(left))
    # The first cell is fetched on its second try; then too little time is left, so the
    # second cell is given up and decided as STALE rather than the function timing out.
    assert len(result["fetched"]) == 1 and len(result["failed"]) == 1
    decide.run(world, result)
    states = sorted(night_of(world, f)["state"] for f in fields)
    assert "STALE" in states and states != ["STALE", "STALE"]


def test_a_later_try_the_same_evening_replaces_a_stale_night(world):
    seed_memories(world)
    field = add_field(world)

    def down(url):
        raise OSError("down")

    world.fetch = down
    evening_watch(world)
    assert night_of(world, field)["state"] == "STALE"
    world.fetch = lambda url: live_payload()
    evening_watch(world, now="2026-12-13T17:00:00+05:30")
    record = night_of(world, field)
    assert record["state"] == "CALL" and record["execution_arn"]
    assert len(executions(world)) == 1


def test_a_later_try_does_not_fetch_again_what_it_already_has(world):
    seed_memories(world)
    add_field(world)
    asked = []
    world.fetch = lambda url: asked.append(url) or live_payload()
    evening_watch(world)
    evening_watch(world, now="2026-12-13T17:00:00+05:30")
    assert len(asked) == 1

"""Task 5: what Pehra tells the farmer to do, and how it says it."""

import xml.etree.ElementTree as ET
from datetime import date

import pytest

from pehra.advice import ALL_ADVICE, advice_for, advice_for_decision
from pehra.decide import decide
from pehra.models import Field
from pehra.words import KINDS, all_template_text, message
from test_decide import FATEHPUR_LIKE, VEG, night_with_min, watch_time

DAY = date(2026, 12, 13)
POTATO = Field(id="p", name="गुरमीत", lat=0, lon=0, crop="potato", sown="dussehra_diwali")
MUSTARD = Field(id="m", name="सुरेश", lat=0, lon=0, crop="mustard", sown="before_dussehra")
NURSERY = Field(id="n", name="कमला", lat=0, lon=0, crop="nursery")


def call_decision(low=7.0):
    night = night_with_min(low)
    return decide(night, VEG, FATEHPUR_LIKE, watch_time(night))


def test_only_three_actions_exist():
    assert set(ALL_ADVICE) == {"water_evening", "cover_nursery", "no_hoeing"}
    for field in (VEG, POTATO, MUSTARD, NURSERY):
        for watered in (False, True):
            assert set(advice_for(field, DAY, watered)) <= set(ALL_ADVICE)


def test_vegetables_get_all_three():
    assert advice_for(VEG, DAY, False) == ["water_evening", "cover_nursery", "no_hoeing"]


def test_second_night_drops_watering():
    assert advice_for(VEG, DAY, True) == ["cover_nursery", "no_hoeing"]


def test_mustard_is_not_told_to_cover():
    assert "cover_nursery" not in advice_for(MUSTARD, DAY, False)


def test_quiet_and_stale_decisions_get_no_advice():
    night = night_with_min(14.0, cloud=90.0)
    quiet = decide(night, VEG, FATEHPUR_LIKE, watch_time(night))
    stale = decide(None, VEG, FATEHPUR_LIKE, watch_time(night))
    assert quiet.state == "QUIET" and stale.state == "STALE"
    assert advice_for_decision(quiet, VEG, DAY) == []
    assert advice_for_decision(stale, VEG, DAY) == []


def test_no_smoke_or_spray_words():
    text = all_template_text().lower()
    for banned in ("smoke", "acid", "thiourea", "sulphur", "sulfur",
                   "धुआँ", "धुंआ", "धुआं", "तेज़ाब", "तेजाब", "अम्ल", "गंधक", "थायो"):
        assert banned not in text, banned


def test_fog_word_is_never_used():
    assert "कोहरा" not in all_template_text()
    assert "कोहरे" not in all_template_text()


def test_call_message_carries_the_low_and_the_name():
    decision = call_decision(7.0)  # estimate: 7.0 - 8.0 = -1.0
    msg = message("call", "hi", field=VEG, decision=decision, advice=advice_for(VEG, DAY, False))
    assert "रामलाल" in msg.text
    assert "-1°C" in msg.text
    assert "पाला" in msg.text and "हल्की सिंचाई" in msg.text and "ढक" in msg.text


def test_negative_low_is_spoken_in_words():
    decision = call_decision(7.0)
    msg = message("call", "hi", field=VEG, decision=decision, advice=["water_evening"])
    assert "शून्य से एक डिग्री नीचे" in msg.ssml
    assert "-1" not in msg.ssml


def test_spoken_low_is_at_most_two_digits():
    for low in (7.4, 9.9, 10.2, 25.0, -20.0):
        decision = call_decision(low)
        msg = message("call", "en", field=VEG, decision=decision, advice=[])
        shown = msg.text.split("about ")[1].split("°C")[0]
        assert len(shown.lstrip("-")) <= 2 and float(shown) == int(float(shown))


def test_potato_watering_depends_on_green_leaves():
    msg = message("call", "hi", field=POTATO, decision=call_decision(), advice=["water_evening"])
    assert "पत्ते हरे" in msg.text


def test_ssml_is_valid_and_uses_only_safe_tags():
    for kind in KINDS:
        for lang in ("hi", "en"):
            msg = message(kind, lang, field=VEG, decision=call_decision(),
                          advice=advice_for(VEG, DAY, False), neighbour="श्याम")
            root = ET.fromstring(msg.ssml)
            assert root.tag == "speak"
            assert {el.tag for el in root.iter()} <= {"speak", "break", "prosody", "lang"}


def test_name_with_markup_characters_is_escaped():
    odd = Field(id="x", name="राम <&> लाल", lat=0, lon=0, crop="vegetable")
    msg = message("call", "hi", field=odd, decision=call_decision(), advice=[])
    ET.fromstring(msg.ssml)  # must still parse
    assert "राम <&> लाल" in msg.text


def test_every_kind_exists_in_both_languages():
    assert set(KINDS) == {"call", "repeat", "heads_up", "neighbour", "morning", "thanks", "cannot"}
    for kind in KINDS:
        hi = message(kind, "hi", field=VEG, decision=call_decision(), advice=[], neighbour="श्याम")
        en = message(kind, "en", field=VEG, decision=call_decision(), advice=[], neighbour="Shyam")
        assert hi.text and en.text and hi.text != en.text


def test_unknown_kind_is_refused():
    with pytest.raises(ValueError):
        message("shout", "hi", field=VEG, decision=call_decision(), advice=[])


def test_neighbour_message_names_both_people():
    msg = message("neighbour", "hi", field=VEG, decision=call_decision(), advice=[],
                  neighbour="श्याम")
    assert "श्याम" in msg.text and "रामलाल" in msg.text


# What the bot says outside the voice note: buttons, replies, the practice label.

def test_bot_words_exist_in_both_languages():
    from pehra.words import BOT

    assert set(BOT["hi"]) == set(BOT["en"])
    assert all(text.strip() for lang in BOT.values() for text in lang.values())


def test_bot_words_are_guarded_like_every_other_word():
    from pehra.words import BOT

    assert BOT["hi"]["done"] in all_template_text()
    assert BOT["en"]["demo_wait"] in all_template_text()


def test_practice_label_names_the_night_and_says_practice():
    from pehra.words import practice_label

    label = practice_label(date(2026, 12, 13))
    assert label == "RECORDED · 13 Dec 2026 · अभ्यास"


def test_bot_reply_fills_in_names_and_refuses_unknown_keys():
    from pehra.words import bot

    assert "रामलाल" in bot("welcome_farmer", "hi", name="रामलाल")
    assert "Shyamlal" in bot("welcome_neighbour", "en", name="Ramlal", neighbour="Shyamlal")
    try:
        bot("no_such_reply", "hi")
    except KeyError:
        pass
    else:
        raise AssertionError("an unknown reply was accepted")


def test_buttons_are_short_enough_to_read_at_a_glance():
    from pehra.words import BOT

    for key in ("done", "cannot", "frost", "clear", "page"):
        assert len(BOT["hi"][key]) <= 20, key


def test_a_heads_up_gives_this_fields_own_advice():
    night = night_with_min(9.5)
    heads_up = decide(night, MUSTARD, FATEHPUR_LIKE, watch_time(night))
    assert heads_up.state == "HEADS_UP"
    advice = advice_for_decision(heads_up, MUSTARD, DAY)
    assert "cover_nursery" not in advice
    for lang in ("hi", "en"):
        text = message("heads_up", lang, field=MUSTARD, decision=heads_up, advice=advice).text
        assert "नर्सरी" not in text and "nursery" not in text.lower(), lang
    veg = message("heads_up", "en", field=VEG, decision=heads_up,
                  advice=advice_for(VEG, DAY, False)).text
    assert "nursery" in veg.lower()

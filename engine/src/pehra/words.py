"""Pehra's words. Fixed templates with slots, in Hindi and English.

The vocabulary follows Rajasthan agriculture department advisories: पाला (frost),
हल्की सिंचाई (light irrigation), ढकना with टाट, पॉलीथिन, भूसा (to cover with
sacking, polythene, straw).
"""

from __future__ import annotations

from dataclasses import dataclass
from xml.sax.saxutils import escape

from pehra.advice import COVER, NO_HOE, WATER
from pehra.decide import CALL, HEADS_UP, Decision
from pehra.models import Field

KINDS = ("call", "repeat", "heads_up", "neighbour", "morning", "thanks", "cannot")

HINDI_NUMBERS = ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस",
                 "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह"]

ADVICE_LINES = {
    "hi": {
        WATER: "शाम को ही हल्की सिंचाई कर दीजिए।",
        "water_potato": "आलू के पत्ते हरे हैं तो शाम को ही हल्की सिंचाई कर दीजिए।",
        COVER: "नर्सरी और छोटे पौधों को टाट, पॉलीथिन या भूसे से ढक दीजिए, "
               "और सुबह धूप निकलने पर हटा दीजिए।",
        NO_HOE: "पाले के दिनों में निराई-गुड़ाई मत कीजिए।",
    },
    "en": {
        WATER: "Give a light irrigation this evening, before dark.",
        "water_potato": "If the potato leaves are still green, give a light irrigation "
                        "this evening.",
        COVER: "Cover the nursery and young plants with sacking, polythene or straw, "
               "and uncover them once the sun is up.",
        NO_HOE: "Do not hoe or weed while the frost lasts.",
    },
}

TEMPLATES = {
    "hi": {
        "call": ["नमस्कार {name} जी।", "पहरा की तरफ़ से।",
                 "आज रात आपके खेत पर पाला पड़ने का डर है।",
                 "पारा करीब {low} तक गिर सकता है।", "{advice}",
                 "कर लें तो नीचे का बटन दबा दीजिए।"],
        "repeat": ["{name} जी, पहरा।", "आज रात फिर पाला पड़ सकता है।",
                   "पारा करीब {low} तक गिर सकता है।", "{advice}",
                   "कर लें तो बटन दबा दीजिए।"],
        "heads_up": ["{name} जी, पहरा की तरफ़ से।",
                     "आज रात ठंड तेज़ रहेगी, पाले का थोड़ा डर है।",
                     "पारा करीब {low} तक जा सकता है।", "नर्सरी और छोटे पौधे ढककर रखिए।"],
        "neighbour": ["नमस्कार {neighbour} जी।", "पहरा की तरफ़ से।",
                      "आज रात {name} जी के खेत पर पाला पड़ने का डर है।",
                      "उनसे बात नहीं हो पाई।", "कृपया उन्हें ख़बर कर दीजिए।"],
        "morning": ["{name} जी, राम राम।", "सुबह खेत में पाला था?",
                    "नीचे बटन दबाकर बता दीजिए।"],
        "thanks": ["धन्यवाद {name} जी।", "पहरा जारी है।", "आराम से सो जाइए।"],
        "cannot": ["ठीक है {name} जी।", "हम आपके पड़ोसी को ख़बर कर रहे हैं।"],
    },
    "en": {
        "call": ["Namaste {name} ji.", "This is Pehra.",
                 "Frost is likely on your field tonight.",
                 "It may fall to about {low}.", "{advice}",
                 "When it is done, press the button below."],
        "repeat": ["{name} ji, this is Pehra.", "Frost may fall again tonight.",
                   "It may fall to about {low}.", "{advice}",
                   "When it is done, press the button."],
        "heads_up": ["{name} ji, this is Pehra.",
                     "Tonight will be sharply cold, with a small chance of frost.",
                     "It may fall to about {low}.", "Keep the nursery and young plants covered."],
        "neighbour": ["Namaste {neighbour} ji.", "This is Pehra.",
                      "Frost is likely on {name} ji's field tonight.",
                      "We could not reach them.", "Please let them know."],
        "morning": ["Good morning {name} ji.", "Was there frost on the field this morning?",
                    "Press a button below to tell us."],
        "thanks": ["Thank you {name} ji.", "The watch continues.", "Sleep well."],
        "cannot": ["All right {name} ji.", "We are telling your neighbour now."],
    },
}


@dataclass(frozen=True)
class Message:
    kind: str
    lang: str
    text: str  # for the screen and for captions
    ssml: str  # for the voice


def evening_kind(state: str, called_yesterday: bool = False) -> str | None:
    """Which message a state sends in the evening. A quiet or undecided night sends none."""
    if state == CALL:
        return "repeat" if called_yesterday else "call"
    return "heads_up" if state == HEADS_UP else None


def expected_low(decision: Decision) -> int | None:
    """The field's likely low as a whole number: one or two digits a farmer can read."""
    if decision.estimate is None:
        return None
    return int(round(decision.estimate.mean))


def _shown(low: int | None) -> str:
    return "?" if low is None else f"{low}°C"


def _spoken(low: int | None, lang: str) -> str:
    if low is None:
        return ""
    if lang == "hi":
        size = abs(low)
        word = HINDI_NUMBERS[size] if size < len(HINDI_NUMBERS) else str(size)
        if low < 0:
            return f"शून्य से {word} डिग्री नीचे"
        return f"{word} डिग्री"
    return f"{-low} degrees below zero" if low < 0 else f"{low} degrees"


def _advice_lines(advice: list[str], field: Field, lang: str) -> list[str]:
    lines = []
    for action in advice:
        key = "water_potato" if action == WATER and field.crop == "potato" else action
        lines.append(ADVICE_LINES[lang][key])
    return lines


def message(kind: str, lang: str, *, field: Field, decision: Decision, advice: list[str],
            neighbour: str = "") -> Message:
    if kind not in KINDS:
        raise ValueError(f"Pehra has no message of kind {kind!r}")
    low = expected_low(decision)
    shown, spoken = [], []
    for template in TEMPLATES[lang][kind]:
        if template == "{advice}":
            lines = _advice_lines(advice, field, lang)
            shown += lines
            spoken += [escape(line) for line in lines]
            continue
        shown.append(template.format(name=field.name, neighbour=neighbour, low=_shown(low)))
        spoken.append(template.format(name=escape(field.name), neighbour=escape(neighbour),
                                      low=_spoken(low, lang)))
    body = '<break time="350ms"/>'.join(spoken)
    return Message(kind, lang, " ".join(shown),
                   f'<speak><prosody rate="90%">{body}</prosody></speak>')


def all_template_text() -> str:
    """Every word Pehra can say, for tests that guard the vocabulary."""
    parts = []
    for lang in TEMPLATES:
        for sentences in TEMPLATES[lang].values():
            parts += sentences
        parts += ADVICE_LINES[lang].values()
    return "\n".join(parts)

"""Deterministic display-text normalization before local Kokoro phonemization."""
import re
import json
import sys


ONES = [
    "zero", "one", "two", "three", "four", "five", "six", "seven",
    "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
    "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
]
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
ORDINALS = {
    2: "half", 3: "third", 4: "fourth", 5: "fifth", 6: "sixth", 7: "seventh",
    8: "eighth", 9: "ninth", 10: "tenth", 11: "eleventh", 12: "twelfth",
    13: "thirteenth", 14: "fourteenth", 15: "fifteenth", 16: "sixteenth",
    17: "seventeenth", 18: "eighteenth", 19: "nineteenth", 20: "twentieth",
    100: "hundredth",
}


def integer_words(value):
    value = int(value)
    if value < 0:
        return "negative " + integer_words(-value)
    if value < 20:
        return ONES[value]
    if value < 100:
        return TENS[value // 10] + ("-" + ONES[value % 10] if value % 10 else "")
    if value < 1000:
        tail = integer_words(value % 100) if value % 100 else ""
        return integer_words(value // 100) + " hundred" + (" " + tail if tail else "")
    if value < 1_000_000:
        tail = integer_words(value % 1000) if value % 1000 else ""
        return integer_words(value // 1000) + " thousand" + (" " + tail if tail else "")
    raise ValueError("Spoken number normalization supports integers below one million")


def ordinal(denominator):
    value = int(denominator)
    if value in ORDINALS:
        return ORDINALS[value]
    if value < 100 and value % 10:
        return TENS[value // 10] + "-" + ordinal(value % 10)
    if value < 100 and value % 10 == 0:
        return TENS[value // 10] + "ieth"
    return integer_words(value) + "th"


def normalize_for_speech(text):
    """Return a spoken form while leaving display captions unchanged."""
    value = str(text)
    value = re.sub(
        r"\b(\d+)\s*m\s*/\s*s\s*[²2](?=$|[\s.,!?;:])",
        lambda m: f"{integer_words(m[1])} meters per second squared",
        value,
        flags=re.I,
    )
    value = re.sub(
        r"\b(\d+)\s*m\s*/\s*s\b",
        lambda m: f"{integer_words(m[1])} meters per second",
        value,
        flags=re.I,
    )
    value = re.sub(
        r"\b(\d+)\s*N\b",
        lambda m: f"{integer_words(m[1])} newtons",
        value,
    )
    value = re.sub(
        r"\b(\d+)\s*°\s*C\b",
        lambda m: f"{integer_words(m[1])} degrees Celsius",
        value,
        flags=re.I,
    )
    value = re.sub(
        r"\b(\d+)\s*%",
        lambda m: f"{integer_words(m[1])} percent",
        value,
    )
    value = re.sub(
        r"\b([A-Za-z])\s*=\s*(\d+)\s*([A-Za-z])\s*([+-])\s*(\d+)\b",
        lambda m: f"{m[1]} equals {integer_words(m[2])} {m[3]} {('plus' if m[4] == '+' else 'minus')} {integer_words(m[5])}",
        value,
    )
    value = re.sub(
        r"\b(\d+)\s*:\s*(\d+)\b",
        lambda m: f"{integer_words(m[1])} to {integer_words(m[2])}",
        value,
    )
    value = re.sub(
        r"\b(\d+)\s*/\s*(\d+)\b",
        lambda m: f"{integer_words(m[1])} {ordinal(m[2])}{'' if int(m[1]) == 1 else 's'}",
        value,
    )
    value = value.replace("₂", " two ")
    return re.sub(r"\s+", " ", value).strip()


if __name__ == "__main__":
    values = json.loads(sys.argv[1]) if len(sys.argv) > 1 else json.loads(sys.stdin.read())
    print(json.dumps([normalize_for_speech(value) for value in values]))


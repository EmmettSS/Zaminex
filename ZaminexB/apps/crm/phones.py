import unicodedata


def normalize_phone(value):
    digits = "".join(str(unicodedata.decimal(character)) for character in str(value or "") if character.isdecimal())
    if digits.startswith("0098"):
        digits = "0" + digits[4:]
    elif digits.startswith("98") and len(digits) > 10:
        digits = "0" + digits[2:]
    return digits


def valid_contact_phone(value):
    import re
    raw = str(value or "").strip()
    if not re.fullmatch(r"\+?[\d\s()-]+", raw):
        return False
    return bool(re.fullmatch(r"0[1-9]\d{9}", normalize_phone(raw)))


def is_contact_mobile(value):
    import re
    return bool(re.fullmatch(r"09[0-9]{9}", normalize_phone(value)))

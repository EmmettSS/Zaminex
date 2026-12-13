"""Canonical human-facing names; login identifiers are never name fallbacks."""

MISSING_PERSON_NAME = "نام و نام خانوادگی ثبت نشده"


def person_name_from_fields(profile_name, account_name, username):
    profile_name = (profile_name or "").strip()
    account_name = (account_name or "").strip()
    # Older profile creation copied the login when no name had been supplied.
    if profile_name == username:
        profile_name = ""
    return profile_name or account_name or MISSING_PERSON_NAME


def staff_display_name(user):
    if user is None:
        return None
    profile = getattr(user, "consultant_profile", None)
    return person_name_from_fields(
        getattr(profile, "full_name", ""), user.get_full_name(), user.username,
    )

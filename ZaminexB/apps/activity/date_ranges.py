"""Calendar-day boundaries shared by activity counts and their report."""
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

TEHRAN = ZoneInfo("Asia/Tehran")


def activity_date_bounds(start, end):
    """Include all instants on both dates using an exclusive next-day bound."""
    return (
        datetime.combine(start, time.min, tzinfo=TEHRAN),
        datetime.combine(end + timedelta(days=1), time.min, tzinfo=TEHRAN),
    )

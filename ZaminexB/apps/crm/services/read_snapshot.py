"""Share read decisions only while producing one response representation."""
from contextlib import contextmanager
from contextvars import ContextVar

_values = ContextVar('inquiry_representation_read_snapshot', default=None)


@contextmanager
def inquiry_read_snapshot():
    token = _values.set({})
    try:
        yield
    finally:
        _values.reset(token)


def inquiry_read_value(key, calculate):
    values = _values.get()
    if values is None:
        return calculate()
    if key not in values:
        values[key] = calculate()
    return values[key]

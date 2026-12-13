"""Narrow compatibility handling for Python 3.14 ASGI cancellation noise."""
import asyncio
import logging


class ExpectedASGICancellationFilter(logging.Filter):
    """Keep real errors; omit only the known asgiref shield cancellation log.

    This changes logging only. Cancellation still propagates through ASGI.
    Remove when the deployed Python includes CPython GH-158599.
    """

    def filter(self, record):
        if (record.name != 'asyncio'
                or record.getMessage().split('\n', 1)[0] != 'CancelledError exception in shielded future'
                or not record.exc_info
                or type(record.exc_info[1]) is not asyncio.CancelledError):
            return True
        traceback = record.exc_info[2]
        while traceback is not None:
            if traceback.tb_frame.f_globals.get('__name__') == 'asgiref.sync':
                return False
            traceback = traceback.tb_next
        return True

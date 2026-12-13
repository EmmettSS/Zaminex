"""Validated property videos and bounded single-range streaming."""
import re
import uuid
from django.core.exceptions import ValidationError
from django.http import FileResponse, HttpResponse, StreamingHttpResponse

MAX_VIDEO_SIZE = 50 * 1024 * 1024
MAX_PROPERTY_VIDEOS = 3


def video_upload_path(instance, filename):
    extension = filename.rsplit('.', 1)[-1].lower()
    return f'properties/videos/{instance.property_id}/{uuid.uuid4().hex}.{extension}'


def validate_property_video(file):
    if not file or not 0 < file.size <= MAX_VIDEO_SIZE:
        raise ValidationError('حجم ویدئو باید حداکثر ۵۰ مگابایت باشد.')
    extension = file.name.rsplit('.', 1)[-1].lower()
    position = file.tell()
    try:
        file.seek(0)
        header = file.read(4096)
    finally:
        file.seek(position)
    mp4 = extension == 'mp4' and len(header) >= 12 and header[4:8] == b'ftyp'
    webm = extension == 'webm' and header.startswith(b'\x1a\x45\xdf\xa3') and b'webm' in header
    if not (mp4 or webm):
        raise ValidationError('فقط ویدئوی MP4 یا WebM با ساختار معتبر مجاز است.')


def video_response(request, field):
    size = field.size
    content_type = 'video/webm' if field.name.lower().endswith('.webm') else 'video/mp4'
    requested = request.headers.get('Range')
    if requested:
        match = re.fullmatch(r'bytes=(\d*)-(\d*)', requested)
        try:
            if not match or not any(match.groups()):
                raise ValueError
            first, last = match.groups()
            start = int(first) if first else max(0, size - int(last))
            end = min(int(last), size - 1) if first and last else size - 1
            if start >= size or start > end or (not first and int(last) == 0):
                raise ValueError
        except ValueError:
            response = HttpResponse(status=416)
            response['Content-Range'] = f'bytes */{size}'
            return response
        def chunks():
            with field.open('rb') as stream:
                stream.seek(start)
                remaining = end - start + 1
                while remaining:
                    chunk = stream.read(min(64 * 1024, remaining))
                    if not chunk:
                        break
                    remaining -= len(chunk)
                    yield chunk
        response = StreamingHttpResponse(chunks() if request.method != 'HEAD' else (), status=206, content_type=content_type)
        response['Content-Range'] = f'bytes {start}-{end}/{size}'
        response['Content-Length'] = str(end - start + 1)
    else:
        response = FileResponse(field.open('rb'), content_type=content_type) if request.method != 'HEAD' else HttpResponse(content_type=content_type)
        response['Content-Length'] = str(size)
    response['Accept-Ranges'] = 'bytes'
    response['X-Content-Type-Options'] = 'nosniff'
    response['Content-Disposition'] = 'inline'
    return response

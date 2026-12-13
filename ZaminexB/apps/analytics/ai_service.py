from __future__ import annotations

import hashlib
import datetime
import json
import re
import time
import urllib.error
import urllib.request
from typing import Any, Callable
from urllib.parse import urlsplit
from contextlib import contextmanager

from django.conf import settings
from django.db import connection
from django.utils import timezone

from apps.common import cache_utils
from apps.common.crypto import SecretDecryptionError
from apps.common.models import CompanySettings

from .models import AIInsightCache

AI_CACHE_TTL = 7 * 24 * 3600

_AI_LOCK_TIMEOUT = 210
_AI_LOCK_WAIT = 15


class AIError(Exception):
    """"""


class AIDisabledError(AIError):
    """The selected analysis is disabled by the company policy."""


class AIResponseError(AIError):
    """The provider returned an empty, incomplete, or unreadable analysis."""


class AIBusyError(AIError):
    """Generation cannot start safely while another request may own it."""


@contextmanager
def _ai_generation_lock(entity: str, entity_id: Any, *, db_connection=None):
    """A session lock outlives cache leases without holding a DB transaction."""
    db = db_connection if db_connection is not None else connection
    key = int.from_bytes(
        hashlib.sha256(f"zaminex:ai:generation:{entity}:{entity_id}".encode()).digest()[:8],
        byteorder="big", signed=True,
    )
    if db.vendor != "postgresql":
        raise AIBusyError("قفل امن تحلیل در دسترس نیست؛ کمی بعد دوباره بررسی کنید.")
    try:
        db.ensure_connection()
        session = db.connection
        with session.cursor() as cursor:
            cursor.execute("SELECT pg_try_advisory_lock(%s)", [key])
            acquired = cursor.fetchone()[0] is True
    except Exception as exc:
        raise AIBusyError("قفل امن تحلیل در دسترس نیست؛ کمی بعد دوباره بررسی کنید.") from exc
    if not acquired:
        raise AIBusyError("تحلیل این رکورد در حال آماده‌سازی است؛ کمی بعد دوباره بررسی کنید.")
    try:
        yield
    finally:
        # Use the captured session: never reconnect merely to unlock another session.
        try:
            with session.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(%s)", [key])
                released = cursor.fetchone()[0] is True
            if not released:
                raise RuntimeError("AI advisory lock ownership was lost")
        except Exception as exc:
            db.close()
            raise AIBusyError("قفل امن تحلیل آزاد نشد؛ کمی بعد دوباره بررسی کنید.") from exc


def ai_config() -> CompanySettings:
    return CompanySettings.get_solo()


def identify_ai_provider(base_url: str | None, model: str | None) -> str:
    try:
        host = (urlsplit((base_url or "").strip()).hostname or "").lower().rstrip(".")
    except ValueError:
        host = ""
    model_name = (model or "").strip().lower()

    if host.endswith(".openai.azure.com"):
        return "Azure OpenAI"
    if host == "api.openai.com" or host.endswith(".openai.com"):
        return "OpenAI"
    if host == "api.deepseek.com" or host.endswith(".deepseek.com"):
        return "DeepSeek"
    if "generativelanguage" in host or "aiplatform" in host:
        return "Google Gemini"
    if host == "api.anthropic.com" or host.endswith(".anthropic.com"):
        return "Anthropic Claude"
    if host == "api.mistral.ai" or host.endswith(".mistral.ai"):
        return "Mistral AI"
    if host == "api.groq.com" or host.endswith(".groq.com"):
        return "Groq"
    if host == "api.together.xyz" or host.endswith(".together.xyz"):
        return "Together AI"
    if host == "api.fireworks.ai" or host.endswith(".fireworks.ai"):
        return "Fireworks AI"
    if host == "api.cohere.com" or host.endswith(".cohere.com"):
        return "Cohere"
    if host == "openrouter.ai" or host.endswith(".openrouter.ai"):
        return "OpenRouter"
    if host == "api.x.ai" or host.endswith(".x.ai"):
        return "xAI"

    if model_name.startswith(("gpt-", "chatgpt-", "o1-", "o3-", "o4-")) or model_name in {
        "o1",
        "o3",
        "o4",
    }:
        return "OpenAI"
    if model_name.startswith("deepseek-"):
        return "DeepSeek"
    if model_name.startswith("gemini-"):
        return "Google Gemini"
    if model_name.startswith("claude-"):
        return "Anthropic Claude"
    if model_name.startswith(("mistral-", "mixtral-")):
        return "Mistral AI"
    if model_name.startswith("command-"):
        return "Cohere"
    if model_name.startswith("grok-"):
        return "xAI"
    return "سرویس سفارشی سازگار با OpenAI"


def ai_provider_disclosure() -> dict[str, str]:
    settings = ai_config()
    return {
        "name": identify_ai_provider(settings.ai_api_base_url, settings.ai_model),
        "model": (settings.ai_model or "").strip() or "نامشخص",
    }


def is_ai_configured() -> bool:
    s = ai_config()
    return bool(s.ai_enabled and s.ai_api_base_url)


def is_ai_enabled(entity: str) -> bool:
    field = {"property": "ai_property_enabled", "staff": "ai_staff_enabled", "consultant": "ai_staff_enabled"}.get(entity)
    if field is None:
        return False
    config = ai_config()
    return bool(config.ai_enabled and config.ai_api_base_url and getattr(config, field))


def require_ai_enabled(entity: str):
    if not is_ai_enabled(entity):
        raise AIDisabledError("تحلیل هوش مصنوعی این بخش غیرفعال است.")


SYSTEM_ROLE = (
    "تو تحلیلگر ارشد داده در مشاور املاک «زمینکس» هستی. "
    "فقط و فقط بر اساس داده‌های همین یک رکورد که در پیام کاربر آمده تحلیل می‌کنی. "
    "هرگز این رکورد را با ملک یا مشاور دیگری اشتباه نگیر و چیزی را که در داده نیست اختراع نکن. "
    "همیشه فقط یک شیء JSON معتبر برمی‌گردانی و هیچ متن، توضیح یا مقدمه‌ای خارج از JSON نمی‌نویسی."
)

OUTPUT_CONTRACT = (
    "خروجی باید دقیقاً به این شکل باشد و هیچ چیز دیگری (بدون حصار کد، بدون توضیح بیرون از JSON) ننویسی:\n"
    "{\n"
    '  "positives": ["نکته مثبت اول", "نکته مثبت دوم", "نکته مثبت سوم"],\n'
    '  "negatives": ["نکته منفی اول", "نکته منفی دوم", "نکته منفی سوم"],\n'
    '  "summary": "یک بند کامل و حرفه‌ای"\n'
    "}\n"
    "قواعد:\n"
    "- summary حداقل یک بند کامل است (۸۰ تا ۱۴۰ کلمه)، روان و کاربردی؛ هویت همین رکورد (نام و کد) را در بند بیاور.\n"
    "- positives و negatives دقیقاً ۳ مورد دارند. هر مورد یک جملهٔ کوتاه فارسی است و باید به عدد یا شاخص مشخصی از KPIها یا نمودارها اشاره کند.\n"
    "- اگر شاخصی در داده نیست، به‌جای حدس بگو که در داده‌ها ثبت نشده است.\n"
    "- تمام متن قابل نمایش را فارسی ساده بنویس؛ نام فیلدهای داخلی، نام متغیر، فرمول و عبارت انگلیسی را در جمله‌ها تکرار نکن. کلیدهای JSON طبق قالب باقی بمانند.\n"
    "- به‌جای null بنویس «ثبت نشده»؛ نبود داده با مقدار صفر متفاوت است. برای شاخص‌ها از عنوان فارسی استفاده کن.\n"
    "- فقط همین رکورد را توصیف کن."
)


def build_consultant_prompt(consultant: dict[str, Any]) -> str:
    data = json.dumps(consultant, ensure_ascii=False, default=str)
    name = consultant.get("fullName") or consultant.get("name") or "این کارمند"
    ident = consultant.get("id")
    ident_bit = f" با شناسه {ident}" if ident is not None else ""
    return (
        f"هویت قطعی رکورد: کارمند «{name}»{ident_bit}. فقط همین کارمند را تحلیل کن.\n\n"
        f"نقش کارمند: {consultant.get('roleLabel') or consultant.get('role') or 'ثبت نشده'}. "
        "شاخص‌ها را متناسب با این نقش تفسیر کن؛ نبود فعالیت فروش یا بازاریابی برای نقش‌های غیرمرتبط را ضعف فرض نکن.\n"
        f"داده‌های تحلیلی (KPI و نمودارها) به شرح زیر است:\n{data}\n\n"
        "بر اساس همهٔ این شاخص‌ها (تکمیل وظایف، انجام به‌موقع، تکمیل پیگیری، پوشش بازاریابی، "
        "تعامل اخیر، ترکیب فایل و وضعیت پیگیری) یک توصیف حرفه‌ای و کاربردی بنویس.\n"
        + OUTPUT_CONTRACT
    )


def build_property_prompt(property_data: dict[str, Any]) -> str:
    data = json.dumps(property_data, ensure_ascii=False, default=str)
    title = property_data.get("title") or "این ملک"
    code = property_data.get("internalCode") or property_data.get("id") or ""
    code_bit = f" با کد داخلی {code}" if code != "" else ""
    return (
        f"هویت قطعی رکورد: ملک «{title}»{code_bit}. فقط همین ملک را تحلیل کن؛ "
        "املاک دیگر محله صرفاً معیار مقایسهٔ قیمت هستند.\n\n"
        f"داده‌های تحلیلی (مشخصات، KPI و نمودارها) به شرح زیر است:\n{data}\n\n"
        "بر اساس همهٔ شاخص‌ها (قیمت هر متر، انحراف از عرف محله، روزهای حضور در بازار، "
        "تعداد تصاویر، امتیاز تعامل، فایل‌ها، وظایف و پیگیری‌ها) یک توصیف حرفه‌ای و کاربردی بنویس.\n"
        + OUTPUT_CONTRACT
    )


def _urlopen(req, timeout):
    from apps.analytics.ai_url import UnsafeAIURL, assert_public_https_url

    class _SafeRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            try:
                assert_public_https_url(newurl)
            except UnsafeAIURL as exc:
                raise AIError(str(exc)) from exc
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    opener = urllib.request.build_opener(_SafeRedirect)
    return opener.open(req, timeout=timeout)


def _chat_completion(
    system: str, user: str, *, temperature: float = 0.4, max_tokens: int = 1400
) -> str:
    s = ai_config()
    from apps.analytics.ai_url import UnsafeAIURL, assert_public_https_url

    try:
        base_url = assert_public_https_url(s.ai_api_base_url)
    except UnsafeAIURL as exc:
        raise AIError(str(exc)) from exc
    url = base_url.rstrip("/") + "/chat/completions"
    payload: dict[str, Any] = {
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if s.ai_model:
        payload["model"] = s.ai_model
    headers = {"Content-Type": "application/json"}
    if s.ai_api_key_plain:
        headers["Authorization"] = f"Bearer {s.ai_api_key_plain}"

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    timeout = getattr(settings, "AI_REQUEST_TIMEOUT", 60)
    with _urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8")
    try:
        parsed = json.loads(body)
    except (ValueError, TypeError) as exc:
        raise AIResponseError("قالب پاسخ سرویس هوش مصنوعی قابل‌خواندن نیست.") from exc
    if not isinstance(parsed, dict):
        raise AIResponseError("قالب پاسخ سرویس هوش مصنوعی قابل‌خواندن نیست.")
    choices = parsed.get("choices") or []
    if not isinstance(choices, list):
        raise AIResponseError("قالب پاسخ سرویس هوش مصنوعی قابل‌خواندن نیست.")
    choice = choices[0] if choices and isinstance(choices[0], dict) else {}
    if choice.get("finish_reason") == "length":
        raise AIResponseError("تولید تحلیل به سقف خروجی رسید و کامل نشد؛ مدیر سیستم باید تنظیمات مدل را بررسی کند.")
    message = choice.get("message") or {}
    if not isinstance(message, dict):
        raise AIResponseError("قالب پاسخ سرویس هوش مصنوعی قابل‌خواندن نیست.")
    content = message.get("content") or parsed.get("output_text") or parsed.get("content") or ""
    if isinstance(content, list):
        content = "".join(block.get("text", "") for block in content if isinstance(block, dict) and isinstance(block.get("text"), str))
    if not isinstance(content, str) or not content.strip():
        raise AIResponseError("سرویس هوش مصنوعی پاسخ متنی خالی برگرداند؛ تحلیلی دریافت نشد.")
    return content


PROBE_SYSTEM = "You are a connectivity probe for a CRM integration. Reply with JSON only."
PROBE_USER = 'Return exactly this JSON and nothing else: {"ok": true}'


def probe_endpoint() -> str:
    s = ai_config()
    base_url = (s.ai_api_base_url or "").strip().rstrip("/")
    return f"{base_url}/chat/completions" if base_url else ""


def probe_ai_connection() -> dict[str, Any]:
    """Send one small request to the configured provider and report the outcome."""
    started = time.monotonic()
    disclosure = ai_provider_disclosure()
    result: dict[str, Any] = {
        "ok": False,
        "checkedAt": timezone.now().isoformat(),
        "provider": disclosure["name"],
        "model": disclosure["model"],
        "endpoint": probe_endpoint(),
        "latencyMs": 0,
        "sample": "",
        "error": "",
        "detail": "",
    }

    settings_row = ai_config()
    if not (settings_row.ai_api_base_url or "").strip():
        result["error"] = "نشانی پایه سرویس ثبت نشده است."
        return result
    if not (settings_row.ai_model or "").strip():
        result["error"] = "نام مدل ثبت نشده است."
        return result

    try:
        raw = _chat_completion(
            PROBE_SYSTEM, PROBE_USER, temperature=0, max_tokens=40
        )
    except AIError as exc:
        result["error"] = str(exc)
        return result
    except SecretDecryptionError as exc:
        result["error"] = str(exc)
        return result
    except urllib.error.HTTPError as exc:
        result["error"] = f"پاسخ HTTP با کد {exc.code}"
        try:
            result["detail"] = exc.read().decode("utf-8", "replace")[:400]
        except Exception:
            result["detail"] = ""
        return result
    except urllib.error.URLError as exc:
        result["error"] = f"اتصال برقرار نشد: {getattr(exc, 'reason', exc)}"
        return result
    except Exception as exc:
        result["error"] = f"{type(exc).__name__}: {exc}"
        return result

    result["ok"] = True
    result["latencyMs"] = int((time.monotonic() - started) * 1000)
    result["sample"] = raw.strip()[:300]
    return result


def _extract_json(raw: str) -> Any:
    if not raw:
        raise ValueError("پاسخ مدل خالی بود.")

    text = raw.strip()

    fence = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
    if fence:
        text = fence.group(1)

    start = text.find("{")
    if start == -1:
        raise ValueError("پاسخ مدل حاوی JSON نبود.")
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                candidate = text[start : i + 1]
                try:
                    return json.loads(candidate)
                except json.JSONDecodeError:
                    break

    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise ValueError(f"نمی‌توان پاسخ مدل را تفسیر کرد: {e}") from e


def _clean_list(items: Any) -> list[str]:
    if not isinstance(items, list):
        return []
    out: list[str] = []
    for it in items:
        if not isinstance(it, str):
            continue
        s = it.strip()
        if s and s not in out:
            out.append(s)
    return out


def _parse_description(raw: str) -> dict[str, Any]:
    try:
        obj = _extract_json(raw)
    except ValueError as exc:
        raise AIResponseError("پاسخ تحلیل خالی است یا قالب قابل‌خواندن ندارد.") from exc
    if not isinstance(obj, dict):
        raise AIResponseError("قالب پاسخ تحلیل قابل‌خواندن نیست.")
    positives = _clean_list(obj.get("positives") or obj.get("positive") or [])[:3]
    negatives = _clean_list(obj.get("negatives") or obj.get("negative") or [])[:3]
    summary_value = obj.get("summary")
    if summary_value is not None and not isinstance(summary_value, str):
        raise AIResponseError("قالب متن تحلیل قابل‌خواندن نیست.")
    summary = (summary_value or "").strip()
    if not summary and not positives and not negatives:
        raise AIResponseError("پاسخ تحلیل خالی است؛ نتیجه‌ای دریافت نشد.")
    return {
        "positives": positives,
        "negatives": negatives,
        "summary": summary,
    }


def generate_description(data: dict[str, Any], *, entity: str) -> dict[str, Any]:
    require_ai_enabled(entity)
    entity = "consultant" if entity == "staff" else entity
    if not is_ai_configured():
        raise AIError("هوش مصنوعی فعال نیست یا پیکربندی نشده است.")

    if entity == "consultant":
        system = SYSTEM_ROLE
        user = build_consultant_prompt(data)
    else:
        system = SYSTEM_ROLE
        user = build_property_prompt(data)

    raw = _chat_completion(system, user)
    return _parse_description(raw)


_VOLATILE_KEYS = {
    "generatedAt",
    "generated_at",
    "meta",
    "tenureDays",
    "daysOnMarket",
    "effectiveExposureAvg",
    "engagementHeatmap",
    "exposureTimeline",
    "spatialScatter",
    "avgLifespanByChannel",
}


def _normalize_for_fingerprint(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            str(k): _normalize_for_fingerprint(v)
            for k, v in value.items()
            if str(k) not in _VOLATILE_KEYS
        }
    if isinstance(value, (list, tuple)):
        return [_normalize_for_fingerprint(v) for v in value]
    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, float):
        return round(value, 6)
    if hasattr(value, "as_tuple") and hasattr(value, "quantize"):
        return str(value)
    return value


def data_fingerprint(
    data: dict[str, Any], *, entity: str | None = None, entity_id: Any = None
) -> str:
    payload = {
        "formatVersion": 2,
        "entity": entity,
        "entityId": entity_id,
        "data": _normalize_for_fingerprint(data),
    }
    canonical = json.dumps(payload, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _cache_key(entity: str, entity_id: Any) -> str:
    return cache_utils.make_key("ai", "desc", entity, entity_id)


def _store_description(entity: str, entity_id: Any, fingerprint: str, description: dict) -> AIInsightCache:
    bundle = {"fingerprint": fingerprint, "description": description}
    row, _ = AIInsightCache.objects.update_or_create(
        entity=entity,
        entity_id=int(entity_id),
        defaults={"fingerprint": fingerprint, "payload": description},
    )
    cache_utils.cache_set(_cache_key(entity, entity_id), bundle, AI_CACHE_TTL)
    return row


def _staff_refresh_hours() -> int:
    from apps.crm.models import WorkflowSettings

    return max(1, min(720, int(WorkflowSettings.load().staff_ai_refresh_hours)))


def _staff_description(row: AIInsightCache, hours: int) -> dict[str, Any]:
    return {
        **row.payload,
        "generated_at": row.updated_at.isoformat(),
        "next_refresh_at": (row.updated_at + datetime.timedelta(hours=hours)).isoformat(),
    }


def _read_staff_cooldown(entity_id: Any, hours: int) -> dict[str, Any] | None:
    # The database timestamp is authoritative, including when Redis evicts data.
    # Changes to inputs/provider/model do not bypass the staff cost interval.
    row = AIInsightCache.objects.filter(entity="consultant", entity_id=int(entity_id)).first()
    if row is None or not isinstance(row.payload, dict):
        return None
    summary = row.payload.get("summary", "")
    lists = [row.payload.get(key, []) for key in ("positives", "negatives")]
    if not isinstance(summary, str) or any(
        not isinstance(items, list) or any(not isinstance(item, str) for item in items)
        for items in lists
    ):
        return None
    if not summary.strip() and not any(_clean_list(items) for items in lists):
        return None
    if timezone.now() >= row.updated_at + datetime.timedelta(hours=hours):
        return None
    return _staff_description(row, hours)


def _read_cached(entity: str, entity_id: Any, fingerprint: str) -> dict[str, Any] | None:
    bundle = cache_utils.cache_get(_cache_key(entity, entity_id))
    if isinstance(bundle, dict) and bundle.get("fingerprint") == fingerprint:
        desc = bundle.get("description")
        if isinstance(desc, dict):
            return desc

    row = AIInsightCache.objects.filter(entity=entity, entity_id=int(entity_id)).first()
    if row is None:
        return None
    age = timezone.now() - row.updated_at
    if row.fingerprint != fingerprint or age.total_seconds() > AI_CACHE_TTL:
        return None
    cache_utils.cache_set(
        _cache_key(entity, entity_id),
        {"fingerprint": row.fingerprint, "description": row.payload},
        AI_CACHE_TTL,
    )
    return row.payload


def get_cached_description(
    data: dict[str, Any], *, entity: str, entity_id: Any,
    before_generate: Callable[[], None] | None = None,
) -> dict[str, Any]:
    require_ai_enabled(entity)
    entity = "consultant" if entity == "staff" else entity
    if not is_ai_configured():
        raise AIError("هوش مصنوعی فعال نیست یا پیکربندی نشده است.")

    current_fp = data_fingerprint(data, entity=entity, entity_id=entity_id)
    staff_hours = _staff_refresh_hours() if entity == "consultant" else None

    def read_available():
        require_ai_enabled(entity)
        if staff_hours is not None:
            return _read_staff_cooldown(entity_id, staff_hours)
        return _read_cached(entity, entity_id, current_fp)

    cached = read_available()
    if cached is not None:
        return cached

    # Lock the entity, not its changing input fingerprint.
    lock_key = cache_utils.make_key("ai", "lock", entity, entity_id)
    lock_timeout = max(_AI_LOCK_TIMEOUT, int(getattr(settings, "AI_REQUEST_TIMEOUT", 180)) + 30)
    with cache_utils.with_lock(
        lock_key, timeout=lock_timeout, wait=_AI_LOCK_WAIT
    ) as owned:
        cached = read_available()
        if cached is not None:
            return cached

        reacquired = False
        if not owned:
            reacquired = cache_utils.cache_add(lock_key, "1", lock_timeout) is True
            if not reacquired:
                raise AIBusyError("تحلیل در حال آماده‌سازی است یا قفل سرویس در دسترس نیست؛ کمی بعد دوباره بررسی کنید.")
        try:
            with _ai_generation_lock(entity, entity_id):
                # A previous session may have completed before our acquisition.
                cached = read_available()
                if cached is not None:
                    return cached
                # Quota belongs to the provider attempt, after every cache/lock recheck.
                if before_generate is not None:
                    before_generate()
                require_ai_enabled(entity)
                provider = ai_provider_disclosure()
                description = {**generate_description(data, entity=entity), "provider": provider}
                row = _store_description(entity, entity_id, current_fp, description)
                return _staff_description(row, staff_hours) if staff_hours is not None else description
        finally:
            if reacquired:
                cache_utils.cache_delete(lock_key)


def peek_cached_description(
    data: dict[str, Any], *, entity: str, entity_id: Any
) -> dict[str, Any] | None:
    if not is_ai_enabled(entity):
        return None
    entity = "consultant" if entity == "staff" else entity
    if not is_ai_configured():
        return None
    if entity == "consultant":
        return _read_staff_cooldown(entity_id, _staff_refresh_hours())
    current_fp = data_fingerprint(data, entity=entity, entity_id=entity_id)
    return _read_cached(entity, entity_id, current_fp)

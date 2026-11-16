"""Security Utilities: PII Redaction, Token Masking, and Header Sanitization."""
import json
import re
from typing import Any

# Sensitive keys to redact in JSON payloads and headers
SENSITIVE_KEY_PATTERNS = {
    "password",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "authorization",
    "api_key",
    "apikey",
    "private_key",
    "credit_card",
    "card_number",
    "cvv",
    "ssn",
}

REDACTED_STR = "[REDACTED]"


def redact_pii_json(obj: Any) -> Any:
    """Recursively redacts sensitive keys from a parsed JSON data structure."""
    if isinstance(obj, dict):
        sanitized = {}
        for k, v in obj.items():
            key_lower = str(k).lower().replace("-", "_")
            if any(pattern in key_lower for pattern in SENSITIVE_KEY_PATTERNS):
                sanitized[k] = REDACTED_STR
            else:
                sanitized[k] = redact_pii_json(v)
        return sanitized
    elif isinstance(obj, list):
        return [redact_pii_json(item) for item in obj]
    return obj


def sanitize_payload_text(payload: bytes, max_chars: int = 2000, redact: bool = True) -> str:
    """
    Decodes payload bytes to UTF-8 and applies PII redaction if valid JSON.
    Guarantees output string is bounded to max_chars to prevent memory bloat in logs/telemetry.
    """
    if not payload:
        return ""

    try:
        raw_text = payload.decode("utf-8")
    except UnicodeDecodeError:
        # Binary payload: return hex preview
        return f"<binary data: {len(payload)} bytes, hex: {payload[:32].hex()}...>"

    if not redact:
        return raw_text[:max_chars]

    # Check if text is JSON
    stripped = raw_text.strip()
    if (stripped.startswith("{") and stripped.endswith("}")) or (stripped.startswith("[") and stripped.endswith("]")):
        try:
            parsed = json.loads(raw_text)
            redacted = redact_pii_json(parsed)
            return json.dumps(redacted, separators=(",", ":"))[:max_chars]
        except (json.JSONDecodeError, ValueError):
            pass

    # Generic regex redaction for key=value or "key": "value" patterns in non-standard JSON
    pattern = re.compile(
        r'("(?:' + "|".join(SENSITIVE_KEY_PATTERNS) + r')"\s*[:=]\s*)"[^"]+"',
        re.IGNORECASE,
    )
    sanitized_text = pattern.sub(rf'\1"{REDACTED_STR}"', raw_text)
    return sanitized_text[:max_chars]


def sanitize_headers(header_lines: list[str]) -> list[str]:
    """Sanitizes sensitive headers (Authorization, Cookie, etc.) for safe logging."""
    sanitized = []
    sensitive_headers = {"authorization", "cookie", "set-cookie", "x-api-key"}
    for line in header_lines:
        if not line:
            continue
        key = line.split(":", 1)[0].strip().lower()
        if key in sensitive_headers:
            sanitized.append(f"{line.split(':', 1)[0]}: {REDACTED_STR}")
        else:
            sanitized.append(line)
    return sanitized

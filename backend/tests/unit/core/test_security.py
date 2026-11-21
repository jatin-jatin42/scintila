import json
import pytest
from app.core.security import redact_pii_json, sanitize_payload_text, sanitize_headers


def test_redact_pii_json_nested():
    raw_data = {
        "user_id": "usr_12345",
        "username": "johndoe",
        "password": "SecretPassword!123",
        "auth": {
            "access_token": "eyJhbGciOi...",
            "api_key": "live_key_abcdef",
            "safe_counter": 42,
        },
        "payments": [
            {"card_number": "4111222233334444", "status": "approved"},
        ],
    }

    sanitized = redact_pii_json(raw_data)

    assert sanitized["user_id"] == "usr_12345"
    assert sanitized["username"] == "johndoe"
    assert sanitized["password"] == "[REDACTED]"
    assert sanitized["auth"]["access_token"] == "[REDACTED]"
    assert sanitized["auth"]["api_key"] == "[REDACTED]"
    assert sanitized["auth"]["safe_counter"] == 42
    assert sanitized["payments"][0]["card_number"] == "[REDACTED]"
    assert sanitized["payments"][0]["status"] == "approved"


def test_sanitize_payload_text_json():
    payload = json.dumps({"token": "secret_abc_123", "action": "login"}).encode("utf-8")
    sanitized = sanitize_payload_text(payload, redact=True)

    assert '"token":"[REDACTED]"' in sanitized
    assert '"action":"login"' in sanitized


def test_sanitize_headers():
    headers = [
        "Host: localhost:8080",
        "Authorization: Bearer my-top-secret-token",
        "Cookie: session_id=xyz; tracker=123",
        "Upgrade: websocket",
    ]

    sanitized = sanitize_headers(headers)

    assert "Authorization: [REDACTED]" in sanitized
    assert "Cookie: [REDACTED]" in sanitized
    assert "Host: localhost:8080" in sanitized
    assert "Upgrade: websocket" in sanitized

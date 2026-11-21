import pytest
from app.engine.framing.masking import apply_mask


def test_xor_masking_symmetric():
    payload = b"Hello, WebSocket RFC 6455!"
    masking_key = b"\x37\xfa\x21\x3d"

    masked = apply_mask(payload, masking_key)
    assert masked != payload

    unmasked = apply_mask(masked, masking_key)
    assert unmasked == payload


def test_xor_masking_invalid_key_length():
    with pytest.raises(ValueError, match="exactly a 4-byte masking key"):
        apply_mask(b"test", b"\x01\x02")

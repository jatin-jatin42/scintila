from app.engine.framing.decoder import parse_frame_header
from app.domain.frames import Opcode


def test_parse_simple_unmasked_text_frame():
    # FIN=1, Opcode=1 (Text), Mask=0, Len=5, Payload="Hello"
    raw = bytes([0b10000001, 0b00000101]) + b"Hello"
    header = parse_frame_header(raw)

    assert header is not None
    assert header.fin is True
    assert header.opcode == Opcode.TEXT
    assert header.masked is False
    assert header.payload_length == 5
    assert header.masking_key is None
    assert header.header_size == 2


def test_parse_masked_client_frame():
    # FIN=1, Opcode=1, Mask=1, Len=4, Key=1234
    key = b"\x11\x22\x33\x44"
    raw = bytes([0b10000001, 0b10000100]) + key + b"test"
    header = parse_frame_header(raw)

    assert header is not None
    assert header.fin is True
    assert header.masked is True
    assert header.masking_key == key
    assert header.payload_length == 4
    assert header.header_size == 6

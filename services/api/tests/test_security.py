from datetime import timedelta
from app.security import hash_password, verify_password, create_token, decode_token

def test_password_hash_is_not_plaintext_and_verifies():
    hashed = hash_password("correct-horse-battery")
    assert hashed != "correct-horse-battery"
    assert verify_password("correct-horse-battery", hashed)
    assert not verify_password("wrong-password", hashed)

def test_jwt_round_trip():
    token = create_token("user-123", "access", timedelta(minutes=5))
    payload = decode_token(token)
    assert payload["sub"] == "user-123"
    assert payload["type"] == "access"

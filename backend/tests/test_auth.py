"""Signing in, and that the API needs a signed-in user."""
from tests.conftest import TEST_PASSWORD


def test_login_sets_session_and_returns_user(client, make_user):
    ola = make_user("Ola")

    response = client.post("/api/auth/login", json={"email": "OLA@test.example", "password": TEST_PASSWORD})

    assert response.status_code == 200
    assert response.json()["id"] == ola.id
    # The session cookie is kept by the client and works on the next request.
    assert client.get("/api/auth/me").json()["email"] == "ola@test.example"


def test_login_with_wrong_password_is_rejected(client, make_user):
    make_user("Ola")

    response = client.post("/api/auth/login", json={"email": "ola@test.example", "password": "wrong"})

    assert response.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_deviations_need_a_signed_in_user(client):
    assert client.get("/api/deviations").status_code == 401

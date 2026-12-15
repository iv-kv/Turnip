"""The placeholder analysis: recognising the demo cases from their image or voice note."""
import pytest

from app.routers.analysis import SAMPLE_IMAGES
from app.seed import load_demo_cases, seed_demo_cases

DEMO = {case["image"] or case["title"]: case for case in load_demo_cases() if case["role"] == "demo"}
SLAB = next(case for case in DEMO.values() if case["title"].startswith("Slab reinforcement"))


@pytest.fixture
def ola(login, make_user):
    return login(make_user("Ola"))


def post_image(client, data: bytes, content_type: str = "image/jpeg"):
    return client.post("/api/analysis/image", files={"file": ("upload.jpg", data, content_type)})


def test_a_sample_image_gives_its_demo_case(ola):
    response = post_image(ola, (SAMPLE_IMAGES / "demo-01.jpg").read_bytes())

    assert response.status_code == 200
    suggestion = response.json()
    case = DEMO["demo-01.jpg"]
    assert suggestion["title"] == case["title"]
    assert suggestion["category"] == "design"
    assert suggestion["discipline"] == case["discipline"]
    assert suggestion["cause"] == case["cause"]
    assert suggestion["solution"] == case["solution"]
    assert suggestion["location"] == case["location"]


def test_any_other_image_gives_no_suggestion(ola):
    response = post_image(ola, b"\xff\xd8\xff" + b"not a sample image")

    assert response.status_code == 200
    assert response.json() is None


def test_a_file_that_is_not_an_image_is_refused(ola):
    assert post_image(ola, b"hello", "text/plain").status_code == 415
    assert post_image(ola, b"not really a jpeg").status_code == 415


def test_a_voice_script_gives_its_demo_case(ola):
    response = ola.post("/api/analysis/text", json={"text": SLAB["voice_script"]})

    assert response.status_code == 200
    assert response.json()["title"] == SLAB["title"]
    assert response.json()["location"] == SLAB["location"]


def test_one_keyword_or_part_of_a_word_is_not_enough(ola):
    # "slab" is one keyword; "avoid" contains "void" but isn't the word.
    response = ola.post("/api/analysis/text", json={"text": "Avoid the slab edge"})

    assert response.status_code == 200
    assert response.json() is None


def test_similar_history_cases_are_included_once_seeded(ola, db, demo_database):
    sample = (SAMPLE_IMAGES / "demo-02.jpg").read_bytes()
    assert post_image(ola, sample).json()["similar_cases"] == []  # nothing seeded yet

    seed_demo_cases(db)
    similar = post_image(ola, sample).json()["similar_cases"]

    assert [case["title"] for case in similar] == [
        "Too little space between pre-cut wall and tunnel portal"
    ]
    assert similar[0]["case_number"].startswith("AVV-")


def test_sign_in_is_required(client):
    assert client.post("/api/analysis/text", json={"text": "plant room slab"}).status_code == 401

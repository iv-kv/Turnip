"""Photo uploads can't be abused: only real images are kept, they're stored under a
random name without metadata (no GPS), and only people on the case can fetch them."""
import io
import re

import pytest
from PIL import Image, PngImagePlugin

from app.routers.attachments import MAX_FILE_BYTES, NOT_AN_IMAGE, PHOTO_TOO_LARGE

GPS_IFD = 0x8825
ORIENTATION = 0x0112
# Oslo, as degrees/minutes/seconds: what a phone writes into a photo's EXIF.
OSLO = {1: "N", 2: (59.0, 54.0, 50.0), 3: "E", 4: (10.0, 45.0, 10.0)}


def photo(fmt: str, size=(40, 20), gps=False, orientation=None) -> bytes:
    """A real image file, optionally with GPS position and rotation in its EXIF."""
    image = Image.new("RGB", size, (200, 80, 40))
    exif = Image.Exif()
    if gps:
        exif.get_ifd(GPS_IFD).update(OSLO)
    if orientation:
        exif[ORIENTATION] = orientation
    out = io.BytesIO()
    image.save(out, fmt, exif=exif.tobytes())
    return out.getvalue()


@pytest.fixture
def people(login, make_user):
    """Signed-in clients: Ola reports the case, Lars has nothing to do with it."""
    return {"ola": login(make_user("Ola")), "lars": login(make_user("Lars"))}


@pytest.fixture
def case_id(people, project):
    response = people["ola"].post(
        "/api/deviations", json={"title": "Crack in the wall", "project_id": project.id}
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


@pytest.fixture
def upload(people, case_id):
    """upload(data, type, filename) as Ola, the reporter."""

    def send(data: bytes, content_type: str, filename: str = "photo.jpg"):
        return people["ola"].post(
            f"/api/deviations/{case_id}/attachments",
            files={"file": (filename, data, content_type)},
        )

    return send


def stored(fake_storage) -> tuple[str, bytes]:
    """The one file in storage: its key and its bytes."""
    assert len(fake_storage) == 1
    return next(iter(fake_storage.items()))


@pytest.mark.parametrize(
    ("fmt", "content_type", "magic"),
    [("JPEG", "image/jpeg", b"\xff\xd8\xff"), ("PNG", "image/png", b"\x89PNG")],
)
def test_real_jpeg_and_png_are_accepted(upload, fake_storage, fmt, content_type, magic):
    response = upload(photo(fmt), content_type)

    assert response.status_code == 201, response.text
    assert response.json()["kind"] == "photo"
    assert response.json()["content_type"] == content_type
    assert stored(fake_storage)[1].startswith(magic)


def test_heic_is_accepted_and_stored_as_jpeg(upload, fake_storage):
    response = upload(photo("HEIF", gps=True), "image/heic", "IMG_0001.HEIC")

    assert response.status_code == 201, response.text
    assert response.json()["content_type"] == "image/jpeg"
    key, data = stored(fake_storage)
    assert key.endswith(".jpg")
    assert not Image.open(io.BytesIO(data)).getexif()


@pytest.mark.parametrize(
    ("data", "content_type", "filename"),
    [
        (b"just some text", "image/jpeg", "notes.txt.jpg"),  # a .txt renamed to .jpg
        (b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 64, "image/jpeg", "setup.exe.jpg"),  # a program
        (b"%PDF-1.7\n" + b"\x00" * 64, "image/jpeg", "drawing.jpg"),  # a PDF
        (b"\xff\xd8\xff\xe0" + b"not really a jpeg" * 10, "image/jpeg", "fake.jpg"),  # right first bytes only
        (photo("PNG"), "image/jpeg", "photo.jpg"),  # a PNG claiming to be a JPEG
    ],
)
def test_files_that_are_not_what_they_claim_are_refused(upload, fake_storage, data, content_type, filename):
    response = upload(data, content_type, filename)

    assert response.status_code == 415
    assert response.json()["detail"] == NOT_AN_IMAGE  # the message the app shows
    assert fake_storage == {}


@pytest.mark.parametrize("content_type", ["image/webp", "image/gif", "application/pdf", "text/plain", ""])
def test_other_types_are_refused(upload, fake_storage, content_type):
    assert upload(photo("PNG"), content_type, "file").status_code == 415
    assert fake_storage == {}


def test_empty_file_is_refused(upload):
    assert upload(b"", "image/jpeg").status_code == 400


def test_file_over_10_mb_is_refused(upload, fake_storage):
    too_big = b"\xff\xd8\xff" + b"\x00" * MAX_FILE_BYTES

    response = upload(too_big, "image/jpeg")

    assert response.status_code == 413
    assert response.json()["detail"] == PHOTO_TOO_LARGE
    assert fake_storage == {}


def test_photo_over_50_megapixels_is_refused(upload, fake_storage):
    # A tiny file that unpacks to 64 megapixels: a "decompression bomb".
    out = io.BytesIO()
    Image.new("1", (8000, 8000)).save(out, "PNG")
    assert len(out.getvalue()) < MAX_FILE_BYTES

    response = upload(out.getvalue(), "image/png", "bomb.png")

    assert response.status_code == 413
    assert "megapixels" in response.json()["detail"]
    assert fake_storage == {}


def test_giant_image_gets_the_same_answer(upload, fake_storage):
    # Over ~179 megapixels Pillow refuses the file itself; still "too big", not "broken".
    out = io.BytesIO()
    Image.new("1", (15000, 15000)).save(out, "PNG")

    response = upload(out.getvalue(), "image/png", "giant.png")

    assert response.status_code == 413
    assert "megapixels" in response.json()["detail"]
    assert fake_storage == {}


def test_colour_profile_cannot_smuggle_data(upload, fake_storage):
    hidden = b"SECRET-PAYLOAD" * 100
    out = io.BytesIO()
    Image.new("RGB", (10, 10)).save(out, "JPEG", icc_profile=hidden)

    assert upload(out.getvalue(), "image/jpeg").status_code == 201
    assert b"SECRET-PAYLOAD" not in stored(fake_storage)[1]


@pytest.mark.parametrize(("fmt", "content_type"), [("JPEG", "image/jpeg"), ("PNG", "image/png")])
def test_stored_copy_has_no_gps_or_other_metadata(upload, fake_storage, fmt, content_type):
    original = photo(fmt, gps=True)
    assert Image.open(io.BytesIO(original)).getexif().get_ifd(GPS_IFD)  # the upload has GPS

    assert upload(original, content_type).status_code == 201

    data = stored(fake_storage)[1]
    image = Image.open(io.BytesIO(data))
    assert not image.getexif()
    assert "exif" not in image.info
    assert b"Exif" not in data


def test_png_text_chunks_are_removed(upload, fake_storage):
    info = PngImagePlugin.PngInfo()
    info.add_text("Location", "59.9139 N, 10.7522 E")
    out = io.BytesIO()
    Image.new("RGB", (10, 10)).save(out, "PNG", pnginfo=info)

    assert upload(out.getvalue(), "image/png", "screenshot.png").status_code == 201
    assert b"Location" not in stored(fake_storage)[1]


def test_rotated_photo_is_stored_upright(upload, fake_storage):
    # Phones save a portrait photo sideways, plus an EXIF note "turn 90 degrees".
    assert upload(photo("JPEG", size=(40, 20), orientation=6), "image/jpeg").status_code == 201

    assert Image.open(io.BytesIO(stored(fake_storage)[1])).size == (20, 40)


def test_data_hidden_after_the_image_is_dropped(upload, fake_storage):
    # A real JPEG with a program glued to its end (a "polyglot" file).
    hidden = b"PK\x03\x04 hidden zip with malware.exe"

    assert upload(photo("JPEG") + hidden, "image/jpeg").status_code == 201
    assert hidden not in stored(fake_storage)[1]


def test_filename_is_never_used_for_storage(upload, fake_storage, case_id):
    assert upload(photo("JPEG"), "image/jpeg", "../../evil.jpg").status_code == 201

    key = stored(fake_storage)[0]
    assert re.fullmatch(rf"deviations/{case_id}/[0-9a-f]{{32}}\.jpg", key)


def test_at_most_five_photos_per_case(upload):
    for _ in range(5):
        assert upload(photo("JPEG"), "image/jpeg").status_code == 201

    assert upload(photo("JPEG"), "image/jpeg").status_code == 409


def test_someone_not_on_the_case_cannot_open_or_add_photos(people, case_id, upload, fake_storage):
    attachment = upload(photo("JPEG"), "image/jpeg").json()

    # Same 404 as for a file that doesn't exist, so ids of other people's files don't leak.
    assert people["lars"].get(attachment["url"]).status_code == 404
    assert people["lars"].get("/api/attachments/999/file").status_code == 404
    assert (
        people["lars"]
        .post(f"/api/deviations/{case_id}/attachments", files={"file": ("x.jpg", photo("JPEG"), "image/jpeg")})
        .status_code
        == 404
    )
    assert len(fake_storage) == 1


def test_photos_need_a_signed_in_user(client, people, case_id, upload):
    attachment = upload(photo("JPEG"), "image/jpeg").json()

    assert client.get(attachment["url"]).status_code == 401

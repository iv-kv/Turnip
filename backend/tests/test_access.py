"""Who may see and change a case: its reporter, its case officer, and admins."""
import io

import pytest
from PIL import Image

from app.models import UserRole

# A real 1x1 PNG: the API decodes every photo it stores.
_png = io.BytesIO()
Image.new("RGB", (1, 1)).save(_png, "PNG")
PNG = _png.getvalue()


@pytest.fixture
def people(login, make_user):
    """Signed-in clients: Ola reports, Ingrid is case officer, Lars is someone else."""
    ola, ingrid, lars = make_user("Ola"), make_user("Ingrid"), make_user("Lars")
    admin = make_user("Admin", role=UserRole.ADMIN)
    return {
        "ingrid_id": ingrid.id,
        "lars_id": lars.id,
        "ola": login(ola),
        "ingrid": login(ingrid),
        "lars": login(lars),
        "admin": login(admin),
    }


@pytest.fixture
def case_id(people, project):
    response = people["ola"].post(
        "/api/deviations",
        json={"title": "A case", "project_id": project.id, "case_officer_id": people["ingrid_id"]},
    )
    return response.json()["id"]


def ids_in_list(client):
    return [case["id"] for case in client.get("/api/deviations").json()]


@pytest.mark.parametrize("who", ["ola", "ingrid", "admin"])
def test_reporter_case_officer_and_admin_see_the_case(people, case_id, who):
    assert people[who].get(f"/api/deviations/{case_id}").status_code == 200
    assert case_id in ids_in_list(people[who])


def test_other_engineers_do_not_see_the_case(people, case_id):
    # 404, not 403: other users can't tell whether the case exists.
    assert people["lars"].get(f"/api/deviations/{case_id}").status_code == 404
    assert case_id not in ids_in_list(people["lars"])


def test_case_officer_changes_status_and_solution(people, case_id):
    response = people["ingrid"].patch(
        f"/api/deviations/{case_id}", json={"status": "fixed", "solution": "New revision"}
    )

    assert response.status_code == 200
    assert response.json()["status"] == "fixed"
    assert response.json()["solution"] == "New revision"


def test_empty_solution_removes_it_and_keeps_status(people, case_id):
    people["ola"].patch(f"/api/deviations/{case_id}", json={"solution": "New revision"})

    response = people["ola"].patch(f"/api/deviations/{case_id}", json={"solution": ""})

    assert response.json()["solution"] is None
    assert response.json()["status"] == "unresolved"


def test_update_is_refused_for_others_and_for_other_fields(people, case_id):
    assert people["lars"].patch(f"/api/deviations/{case_id}", json={"solution": "x"}).status_code == 404
    assert people["ola"].patch(f"/api/deviations/{case_id}", json={"title": "x"}).status_code == 422
    assert people["ola"].patch(f"/api/deviations/{case_id}", json={"status": None}).status_code == 422


def test_admin_reassigns_the_case_officer(people, case_id):
    response = people["admin"].patch(
        f"/api/deviations/{case_id}", json={"case_officer_id": people["lars_id"]}
    )

    assert response.status_code == 200
    assert response.json()["case_officer"]["name"] == "Lars"
    # The new case officer now sees the case; the old one doesn't any more.
    assert case_id in ids_in_list(people["lars"])
    assert case_id not in ids_in_list(people["ingrid"])


def test_admin_removes_the_case_officer(people, case_id):
    response = people["admin"].patch(f"/api/deviations/{case_id}", json={"case_officer_id": None})

    assert response.status_code == 200
    assert response.json()["case_officer"] is None


@pytest.mark.parametrize("who", ["ola", "ingrid"])
def test_only_admins_change_the_case_officer(people, case_id, who):
    response = people[who].patch(
        f"/api/deviations/{case_id}", json={"case_officer_id": people["lars_id"]}
    )

    assert response.status_code == 403
    assert people["admin"].get(f"/api/deviations/{case_id}").json()["case_officer"]["name"] == "Ingrid"


def test_reassigning_to_an_unknown_user_is_refused(people, case_id):
    response = people["admin"].patch(f"/api/deviations/{case_id}", json={"case_officer_id": 999})

    assert response.status_code == 404


def test_only_the_reporter_adds_attachments(people, case_id, fake_storage):
    upload = {"file": ("photo.png", PNG, "image/png")}

    # The case officer can see the case, but not add files to it.
    assert people["ingrid"].post(f"/api/deviations/{case_id}/attachments", files=upload).status_code == 404

    response = people["ola"].post(f"/api/deviations/{case_id}/attachments", files=upload)
    assert response.status_code == 201
    assert response.json()["kind"] == "photo"
    assert [data[:4] for data in fake_storage.values()] == [b"\x89PNG"]  # a cleaned copy

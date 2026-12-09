"""Creating cases: case numbers and the rules for what may be sent."""
from datetime import datetime, timezone

import pytest


def test_cases_get_numbers_in_order_and_start_unresolved(login, make_user, project):
    ola = login(make_user("Ola"))
    year = datetime.now(timezone.utc).year

    first = ola.post("/api/deviations", json={"title": "First", "project_id": project.id})
    second = ola.post("/api/deviations", json={"title": "Second", "project_id": project.id})

    assert first.status_code == 201
    assert first.json()["case_number"] == f"AVV-{year}-0001"
    assert second.json()["case_number"] == f"AVV-{year}-0002"
    assert first.json()["status"] == "unresolved"


def test_register_fields_are_saved(login, make_user, project):
    ingrid = make_user("Ingrid")
    ola = login(make_user("Ola"))

    response = ola.post(
        "/api/deviations",
        json={
            "title": "  Licence server down  ",
            "project_id": project.id,
            "category": "it",
            "involved": "Revit licence server",
            "probability": 2,
            "consequence": 3,
            "cause_category": "other",
            "cause_note": "Server update",
            "case_officer_id": ingrid.id,
            "actions": [{"description": "Restart the server", "owner_id": ingrid.id}],
        },
    )

    assert response.status_code == 201
    case = response.json()
    assert case["title"] == "Licence server down"  # trimmed
    assert case["category"] == "it"
    assert case["case_officer"] == {"id": ingrid.id, "name": "Ingrid"}
    assert [action["description"] for action in case["actions"]] == ["Restart the server"]


@pytest.mark.parametrize(
    "fields",
    [
        pytest.param({"probability": 2}, id="risk without consequence"),
        pytest.param({"cause_category": "other"}, id="other cause without a note"),
        pytest.param({"category": "weather"}, id="unknown category"),
        pytest.param({"occurred_at": "2026-12-09T13:05:00"}, id="time without timezone"),
        pytest.param({"title": "   "}, id="blank title"),
    ],
)
def test_invalid_case_is_rejected(login, make_user, project, fields):
    ola = login(make_user("Ola"))

    response = ola.post("/api/deviations", json={"title": "A case", "project_id": project.id, **fields})

    assert response.status_code == 422


def test_unknown_case_officer_is_rejected(login, make_user, project):
    ola = login(make_user("Ola"))

    response = ola.post(
        "/api/deviations", json={"title": "A case", "project_id": project.id, "case_officer_id": 999}
    )

    assert response.status_code == 404

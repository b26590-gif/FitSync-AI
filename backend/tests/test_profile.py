import mongomock, pytest
from app import create_app

GOOD = {"name": "Demo", "age_group": "18_29", "experience": "beginner", "goals": ["improve_strength", "improve_flexibility"],
        "days": [0, 2, 4], "duration": 30, "location": "home", "equipment": [], "exercise_prefs": ["walking"], "limitations": "",
        "diet": ["vegetarian"], "cuisines": ["south_indian"], "allergies": ["peanuts"], "bedtime": "22:30", "wake_time": "06:30", "cycle_tracking": False}

@pytest.fixture
def ctx():
    app = create_app({"TESTING": True, "MONGO_CLIENT": mongomock.MongoClient(), "DEBUG_RETURN_TOKENS": True})
    c = app.test_client()
    c.post("/api/auth/register", json={"email": "d@example.com", "password": "Demo1234", "name": "D", "age_group": "18_29"})
    tok = c.post("/api/auth/login", json={"email": "d@example.com", "password": "Demo1234"}).get_json()["token"]
    return c, app, {"Authorization": f"Bearer {tok}"}

def test_requires_auth(ctx):
    c, _, _ = ctx
    assert c.post("/api/profile/onboarding", json=GOOD).status_code == 401

@pytest.mark.parametrize("bad", [{"experience": "pro"}, {"goals": []}, {"days": [0, 1, 2, 3, 4, 5, 6]}, {"duration": 5}, {"bedtime": "25:00"}, {"equipment": ["jetpack"]}])
def test_validation(ctx, bad):
    c, _, h = ctx
    assert c.post("/api/profile/onboarding", json={**GOOD, **bad}, headers=h).status_code == 400

def test_plan_shape_and_rest_days(ctx):
    c, _, h = ctx
    r = c.post("/api/profile/onboarding", json=GOOD, headers=h)
    assert r.status_code == 201
    t = r.get_json()["plan"]["template"]
    assert len(t) == 7 and sum(1 for x in t if x["type"] == "rest") == 4
    assert all(x["exercises"] for x in t if x["type"] != "rest")
    assert any("trainer" in n for n in r.get_json()["plan"]["notes"])
    assert c.get("/api/auth/me", headers=h).get_json()["user"]["onboarded"] is True

def test_home_no_equipment_has_no_machines(ctx):
    c, _, h = ctx
    t = c.post("/api/profile/onboarding", json={**GOOD, "days": [0, 1, 2, 3]}, headers=h).get_json()["plan"]["template"]
    names = [e["name"] for s in t for e in s["exercises"]]
    assert names and not any(k in n for n in names for k in ("Machine", "Leg press", "Lat pulldown", "Dumbbell", "Goblet", "Stationary"))

def test_regenerate_archives_old_plan(ctx):
    c, app, h = ctx
    c.post("/api/profile/onboarding", json=GOOD, headers=h)
    c.post("/api/profile/onboarding", json={**GOOD, "days": [1, 3]}, headers=h)
    assert app.db.workout_plans.count_documents({"status": "active"}) == 1
    assert app.db.workout_plans.count_documents({"status": "archived"}) == 1
    plan = c.get("/api/profile/plan", headers=h).get_json()["plan"]
    assert sum(1 for x in plan["template"] if x["type"] != "rest") == 2

def test_cycle_opt_in_sets_consent_and_teen_note(ctx):
    c, _, h = ctx
    r = c.post("/api/profile/onboarding", json={**GOOD, "cycle_tracking": True, "age_group": "13_17"}, headers=h)
    assert any("body weight" in n for n in r.get_json()["plan"]["notes"])
    assert c.get("/api/auth/me", headers=h).get_json()["user"]["consents"]["menstrual_tracking"] is True

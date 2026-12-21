from datetime import date, timedelta
import mongomock, pytest
from app import create_app
from test_profile import GOOD

def make_user(c, email):
    c.post("/api/auth/register", json={"email": email, "password": "Demo1234", "name": "D", "age_group": "18_29"})
    tok = c.post("/api/auth/login", json={"email": email, "password": "Demo1234"}).get_json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    c.post("/api/profile/onboarding", json=GOOD, headers=h)
    return h

@pytest.fixture
def ctx():
    app = create_app({"TESTING": True, "MONGO_CLIENT": mongomock.MongoClient()})
    c = app.test_client()
    return c, app, make_user(c, "a@example.com")

def week(c, h, offset=0, n=14):
    s = date.today() + timedelta(days=offset)
    r = c.get(f"/api/workouts?start={s}&end={s + timedelta(days=n - 1)}", headers=h).get_json()
    return r, [s + timedelta(days=i) for i in range(n)]

def test_library_search_filters_favorites(ctx):
    c, _, h = ctx
    assert len(c.get("/api/exercises", headers=h).get_json()["exercises"]) >= 30
    names = [e["name"] for e in c.get("/api/exercises?q=squat", headers=h).get_json()["exercises"]]
    assert "Bodyweight squat" in names and "Plank" not in names
    assert all(e["equipment"] == "none" for e in c.get("/api/exercises?equipment=none", headers=h).get_json()["exercises"])
    assert not any(e["equipment"] == "machines" for e in c.get("/api/exercises?location=home", headers=h).get_json()["exercises"])
    c.post("/api/exercises/plank/favorite", headers=h)
    fav = c.get("/api/exercises?favorites=1", headers=h).get_json()["exercises"]
    assert [e["slug"] for e in fav] == ["plank"]
    c.delete("/api/exercises/plank/favorite", headers=h)
    assert c.get("/api/exercises?favorites=1", headers=h).get_json()["exercises"] == []
    d = c.get("/api/exercises/plank", headers=h).get_json()["exercise"]
    assert d["form"] and d["mistakes"] and d["safety"] and d["alternative"]

def test_every_plan_exercise_exists_in_library(ctx):
    c, app, _ = ctx
    from app.plans import CATALOG
    lib = {e["name"] for e in app.db.exercises.find()}
    assert {n for items in CATALOG.values() for n, _, _ in items} <= lib

def test_sessions_materialize_once(ctx):
    c, _, h = ctx
    r, days = week(c, h)
    assert len(r["sessions"]) == sum(1 for d in days if d.weekday() in (0, 2, 4))
    assert len(week(c, h)[0]["sessions"]) == len(r["sessions"])

def test_reschedule_skip_replace_customize(ctx):
    c, _, h = ctx
    sid = week(c, h)[0]["sessions"][0]["id"]
    new = (date.today() + timedelta(days=20)).isoformat()
    r = c.post(f"/api/workouts/{sid}/reschedule", json={"date": new}, headers=h).get_json()["session"]
    assert r["date"] == new and r["status"] == "planned"
    assert c.post(f"/api/workouts/{sid}/reschedule", json={"date": "nope"}, headers=h).status_code == 400
    assert c.post(f"/api/workouts/{sid}/skip", json={"reason": "bogus"}, headers=h).status_code == 400
    assert c.post(f"/api/workouts/{sid}/skip", json={"reason": "tired"}, headers=h).get_json()["session"]["status"] == "skipped"
    assert c.post(f"/api/workouts/{sid}/replace", json={"index": 0, "name": "Not real"}, headers=h).status_code == 400
    s = c.post(f"/api/workouts/{sid}/replace", json={"index": 0, "name": "Plank"}, headers=h).get_json()["session"]
    assert s["exercises"][0]["name"] == "Plank" and s["exercises"][0]["replaced_from"]
    assert c.patch(f"/api/workouts/{sid}", json={"duration": 25}, headers=h).get_json()["session"]["duration"] == 25
    assert c.patch(f"/api/workouts/{sid}", json={"duration": 5}, headers=h).status_code == 400
    r, days = week(c, h, n=30)  # skipping or moving a session never removes or duplicates others
    assert len(r["sessions"]) == sum(1 for d in days if d.weekday() in (0, 2, 4))

def test_log_workout_pain_and_history(ctx):
    c, app, h = ctx
    ss = week(c, h)[0]["sessions"]
    sid, name = ss[0]["id"], ss[0]["exercises"][0]["name"]
    body = {"duration_s": 1500, "energy": 4, "exercises": [{"name": name, "completed": True, "sets": [{"reps": 10, "weight": 5, "rest_s": 60}], "difficulty": "right", "pain": True}]}
    r = c.post(f"/api/workouts/{sid}/log", json=body, headers=h).get_json()["session"]["summary"]
    assert r["progression_hold"] and name in r["pain_reported"] and r["total_volume"] == 50 and "healthcare" in r["message"]
    assert app.db.exercise_logs.count_documents({}) == 1
    assert c.post(f"/api/workouts/{sid}/log", json=body, headers=h).status_code == 409
    other = ss[1]["id"]
    app.db.workout_sessions.update_one({"_id": __import__("bson").ObjectId(other)}, {"$set": {"exercises.0.name": name}})
    assert name in c.get(f"/api/workouts/{other}", headers=h).get_json()["previous"]
    assert c.post(f"/api/workouts/{other}/log", json={"exercises": [{"name": "x", "sets": [{"reps": -1}]}]}, headers=h).status_code == 400

def test_pause_stops_new_sessions_and_resume(ctx):
    c, _, h = ctx
    assert c.post("/api/workouts/plan/pause", json={"paused": True}, headers=h).get_json()["paused"] is True
    r, _ = week(c, h, offset=30)
    assert r["sessions"] == [] and r["plan_paused"] is True
    c.post("/api/workouts/plan/pause", json={"paused": False}, headers=h)
    assert len(week(c, h, offset=30)[0]["sessions"]) > 0

def test_user_isolation(ctx):
    c, _, h = ctx
    sid = week(c, h)[0]["sessions"][0]["id"]
    h2 = make_user(c, "b@example.com")
    assert c.get(f"/api/workouts/{sid}", headers=h2).status_code == 404
    assert c.post(f"/api/workouts/{sid}/skip", json={"reason": "busy"}, headers=h2).status_code == 404

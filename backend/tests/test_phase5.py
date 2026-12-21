from datetime import date, timedelta
import pytest
import mongomock
from app import create_app

TODAY = date.today()
def day(n):
    return (TODAY + timedelta(days=n)).isoformat()

@pytest.fixture
def ctx():
    app = create_app({"TESTING": True, "MONGO_CLIENT": mongomock.MongoClient(), "DEBUG_RETURN_TOKENS": True})
    client = app.test_client()
    def account(email, consent=False):
        client.post("/api/auth/register", json={"email": email, "password": "Demo1234", "age_group": "13_17"})
        info = client.post("/api/auth/login", json={"email": email, "password": "Demo1234"}).get_json()
        headers = {"Authorization": "Bearer " + info["token"]}
        client.put("/api/auth/me", headers=headers, json={"consents": {"menstrual_tracking": consent}})
        return headers, info["user"]["id"]
    return app, client, account

def test_consent_and_auth(ctx):
    app, c, account = ctx
    h, _ = account("one@example.com")
    assert c.get("/api/cycle").status_code == 401
    assert c.get("/api/cycle", headers=h).status_code == 403
    assert c.post("/api/cycle/periods", headers=h, json={"start_date": day(-5)}).status_code == 403
    assert c.put("/api/auth/me", headers=h, json={"consents": {"menstrual_tracking": "false"}}).status_code == 400
    assert c.put("/api/auth/me", headers=h, json={"consents": {"menstrual_tracking": True}}).status_code == 200
    r = c.get("/api/cycle", headers=h)
    assert r.status_code == 200 and r.headers["Cache-Control"] == "no-store"
    assert r.json == {"periods": [], "symptoms": [], "today_entry": None, "estimate": None}

def test_period_crud_prediction_and_overlap(ctx):
    _, c, account = ctx
    h, _ = account("one@example.com", True)
    for start in [-78, -50, -22]:
        r = c.post("/api/cycle/periods", headers=h, json={"start_date": day(start), "end_date": day(start + 4)})
        assert r.status_code == 201
    overview = c.get("/api/cycle", headers=h).json
    assert overview["estimate"] == {"date": day(6), "recorded_intervals": 2}
    p = overview["periods"][0]
    assert c.post("/api/cycle/periods", headers=h, json={"start_date": day(-23), "end_date": day(-20)}).status_code == 400
    assert c.post("/api/cycle/periods", headers=h, json={"start_date": day(10)}).status_code == 400
    assert c.post("/api/cycle/periods", headers=h, json={"start_date": "2026-03-99"}).status_code == 400
    assert c.put("/api/cycle/periods/" + p["id"], headers=h, json={"start_date": day(-22), "end_date": day(-23)}).status_code == 400
    assert c.put("/api/cycle/periods/" + p["id"], headers=h, json={"start_date": day(-22), "end_date": day(-17)}).status_code == 200
    assert c.delete("/api/cycle/periods/" + p["id"], headers=h).status_code == 200
    assert c.get("/api/cycle", headers=h).json["estimate"] is None

def test_isolation_and_checkin_upsert(ctx):
    app, c, account = ctx
    h, uid = account("one@example.com", True)
    other, _ = account("two@example.com", True)
    p = c.post("/api/cycle/periods", headers=h, json={"start_date": day(-4)}).json["period"]
    assert c.get("/api/cycle", headers=other).json["periods"] == []
    assert c.delete("/api/cycle/periods/" + p["id"], headers=other).status_code == 404
    assert c.put("/api/cycle/periods/" + p["id"], headers=other, json={"start_date": day(-5)}).status_code == 404
    assert c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"symptoms": ["cramps"], "energy": "low", "notes": "Sample note"}).status_code == 200
    assert c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"symptoms": ["fatigue"], "energy": "okay"}).status_code == 200
    assert app.db.symptom_logs.count_documents({"user_id": uid}) == 1
    month = TODAY.strftime("%Y-%m")
    assert c.get("/api/cycle?month=" + month, headers=h).json["symptoms"][0]["symptoms"] == ["fatigue"]
    assert c.get("/api/cycle?month=" + month, headers=other).json["symptoms"] == []
    assert c.get("/api/cycle?month=2020-01&today=" + day(0), headers=h).json["today_entry"]["symptoms"] == ["fatigue"]
    assert c.delete("/api/cycle/symptoms/" + day(0), headers=other).status_code == 200
    assert app.db.symptom_logs.count_documents({"user_id": uid}) == 1
    assert c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"flow": "invalid"}).status_code == 400
    assert c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"symptoms": [{}]}).status_code == 400
    assert c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"notes": "x"*501}).status_code == 400
    assert c.get("/api/cycle?month=not-a-month", headers=h).status_code == 400

def test_revoke_export_erase_and_account_delete(ctx):
    app, c, account = ctx
    h, uid = account("one@example.com", True)
    c.post("/api/cycle/periods", headers=h, json={"start_date": day(-4)})
    c.put("/api/cycle/symptoms/" + day(0), headers=h, json={"energy": "low"})
    c.put("/api/auth/me", headers=h, json={"consents": {"menstrual_tracking": False}})
    assert c.get("/api/cycle", headers=h).status_code == 403
    assert len(c.get("/api/auth/me/export", headers=h).json["cycle_logs"]) == 1
    assert c.delete("/api/cycle/data", headers=h).status_code == 200
    assert app.db.cycle_logs.count_documents({"user_id": uid}) == 0
    assert app.db.symptom_logs.count_documents({"user_id": uid}) == 0
    c.put("/api/auth/me", headers=h, json={"consents": {"menstrual_tracking": True}})
    c.post("/api/cycle/periods", headers=h, json={"start_date": day(-4)})
    assert c.delete("/api/auth/me", headers=h, json={"password": "Demo1234"}).status_code == 200
    assert app.db.cycle_logs.count_documents({"user_id": uid}) == 0
    assert c.get("/api/cycle", headers=h).status_code == 404

def test_progress_actual_history_only(ctx):
    app, c, account = ctx
    h, uid = account("one@example.com")
    other, other_uid = account("two@example.com")
    session = app.db.workout_sessions.insert_one({"user_id": uid, "date": day(-1), "status": "completed", "title": "Demo", "summary": {"duration_s": 60}}).inserted_id
    app.db.workout_sessions.insert_one({"user_id": uid, "date": day(-2), "status": "planned", "title": "Planned"})
    app.db.workout_sessions.insert_one({"user_id": other_uid, "date": day(-1), "status": "completed", "title": "Other"})
    app.db.exercise_logs.insert_one({"user_id": uid, "session_id": str(session), "date": day(-1), "name": "Example movement", "completed": True, "sets": [{"reps": 2, "weight": 1}]})
    url = "/api/progress?start=" + day(-7) + "&end=" + day(0)
    out = c.get(url, headers=h).json
    assert out["completed"] == 1 and len(out["sessions"]) == 1 and len(out["exercises"]) == 1
    assert c.get(url, headers=other).json["exercises"] == []
    assert c.get("/api/progress?start=wrong&end=wrong", headers=h).status_code == 400

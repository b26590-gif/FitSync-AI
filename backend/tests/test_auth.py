import mongomock, pytest
from app import create_app

@pytest.fixture
def client():
    app = create_app({"TESTING": True, "MONGO_CLIENT": mongomock.MongoClient(), "DEBUG_RETURN_TOKENS": True})
    return app.test_client(), app

def reg(c, email="demo@example.com"):
    return c.post("/api/auth/register", json={"email": email, "password": "Demo1234", "name": "Demo", "age_group": "18_29"})

def login(c):
    return c.post("/api/auth/login", json={"email": "demo@example.com", "password": "Demo1234"}).get_json()["token"]

def test_register_and_duplicate(client):
    c, _ = client
    assert reg(c).status_code == 201
    assert reg(c).status_code == 409

def test_weak_password_and_underage(client):
    c, _ = client
    assert c.post("/api/auth/register", json={"email": "a@b.co", "password": "short"}).status_code == 400
    assert c.post("/api/auth/register", json={"email": "a@b.co", "password": "Demo1234", "age_group": "under_13"}).status_code == 403

def test_login_and_protected(client):
    c, _ = client
    reg(c)
    assert c.post("/api/auth/login", json={"email": "demo@example.com", "password": "bad"}).status_code == 401
    assert c.get("/api/auth/me").status_code == 401
    r = c.get("/api/auth/me", headers={"Authorization": f"Bearer {login(c)}"})
    assert r.get_json()["user"]["email"] == "demo@example.com"

def test_verify_email(client):
    c, _ = client
    tok = reg(c).get_json()["verify_token"]
    assert c.post("/api/auth/verify-email", json={"token": tok}).status_code == 200
    h = {"Authorization": f"Bearer {login(c)}"}
    assert c.get("/api/auth/me", headers=h).get_json()["user"]["email_verified"] is True

def test_reset_password(client):
    c, _ = client
    reg(c)
    tok = c.post("/api/auth/forgot-password", json={"email": "demo@example.com"}).get_json()["reset_token"]
    assert c.post("/api/auth/reset-password", json={"token": tok, "password": "NewPass99"}).status_code == 200
    assert c.post("/api/auth/login", json={"email": "demo@example.com", "password": "NewPass99"}).status_code == 200

def test_consent_update_and_delete(client):
    c, app = client
    reg(c)
    h = {"Authorization": f"Bearer {login(c)}"}
    r = c.put("/api/auth/me", json={"consents": {"ai_sensitive_data": True}}, headers=h)
    assert r.get_json()["user"]["consents"]["ai_sensitive_data"] is True
    uid = r.get_json()["user"]["id"]
    app.db.hydration_logs.insert_one({"user_id": uid, "ml": 250})
    assert c.delete("/api/auth/me", json={"password": "wrong"}, headers=h).status_code == 401
    assert c.delete("/api/auth/me", json={"password": "Demo1234"}, headers=h).status_code == 200
    assert app.db.hydration_logs.count_documents({"user_id": uid}) == 0
    assert app.db.users.count_documents({}) == 0

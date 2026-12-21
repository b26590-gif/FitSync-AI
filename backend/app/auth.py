import re
from datetime import datetime, timezone
import bcrypt
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, jwt_required
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from . import USER_COLLECTIONS, limiter

bp = Blueprint("auth", __name__)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
AGE_GROUPS = {"under_13", "13_17", "18_29", "30_44", "45_59", "60_plus"}
PROFILE_FIELDS = {"name", "age_group"}

def now():
    return datetime.now(timezone.utc)

def err(msg, code=400):
    return jsonify(error=msg), code

def serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])

def public_user(u):
    return {"id": str(u["_id"]), "email": u["email"], "name": u.get("name", ""),
            "age_group": u.get("age_group"), "role": u.get("role", "user"),
            "email_verified": u.get("email_verified", False), "onboarded": u.get("onboarded", False), "consents": u.get("consents", {})}

def hash_pw(pw):
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def check_pw(pw, hashed):
    return bcrypt.checkpw(pw.encode(), hashed.encode())

def valid_password(pw):
    return isinstance(pw, str) and 8 <= len(pw) <= 128 and re.search(r"[A-Za-z]", pw) and re.search(r"\d", pw)

def current_user():
    try:
        return current_app.db.users.find_one({"_id": ObjectId(get_jwt_identity())})
    except Exception:
        return None

@bp.post("/register")
@limiter.limit("10 per hour")
def register():
    d = request.get_json(silent=True) or {}
    email = str(d.get("email", "")).strip().lower()
    if not EMAIL_RE.match(email):
        return err("A valid email is required.")
    if not valid_password(d.get("password")):
        return err("Password must be 8+ characters with letters and numbers.")
    age_group = d.get("age_group")
    if age_group is not None and age_group not in AGE_GROUPS:
        return err("Invalid age group.")
    if age_group == "under_13":
        return err("FitSync is not available for users under 13.", 403)
    if current_app.db.users.find_one({"email": email}):
        return err("An account with this email already exists.", 409)
    user = {"email": email, "password_hash": hash_pw(d["password"]), "name": str(d.get("name", ""))[:80],
            "age_group": age_group, "role": "user", "email_verified": False,
            "consents": {"ai_sensitive_data": False, "menstrual_tracking": False, "wellness_tracking": False, "copilot_memory": False, "journal_tracking": False, "health_record_tracking": False},
            "created_at": now(), "updated_at": now()}
    user["_id"] = current_app.db.users.insert_one(user).inserted_id
    token = serializer().dumps(email, salt="verify-email")
    out = {"user": public_user(user), "message": "Account created. This local version does not send email."}
    if current_app.config["DEBUG_RETURN_TOKENS"]:
        out["verify_token"] = token  # production: send by email instead
    return jsonify(out), 201

@bp.post("/verify-email")
def verify_email():
    token = (request.get_json(silent=True) or {}).get("token", "")
    try:
        email = serializer().loads(token, salt="verify-email", max_age=60 * 60 * 24)
    except (BadSignature, SignatureExpired):
        return err("Invalid or expired token.")
    current_app.db.users.update_one({"email": email}, {"$set": {"email_verified": True, "updated_at": now()}})
    return jsonify(message="Email verified.")

@bp.post("/login")
@limiter.limit("20 per hour")
def login():
    d = request.get_json(silent=True) or {}
    u = current_app.db.users.find_one({"email": str(d.get("email", "")).strip().lower()})
    if not u or not u.get("password_hash") or not check_pw(str(d.get("password", "")), u["password_hash"]):
        return err("Invalid email or password.", 401)
    token = create_access_token(identity=str(u["_id"]), additional_claims={"role": u.get("role", "user")})
    return jsonify(token=token, user=public_user(u))

@bp.post("/forgot-password")
@limiter.limit("5 per hour")
def forgot():
    email = str((request.get_json(silent=True) or {}).get("email", "")).strip().lower()
    out = {"message": "Email delivery is not configured in this local version."}  # no account enumeration
    u = current_app.db.users.find_one({"email": email})
    if u and current_app.config["DEBUG_RETURN_TOKENS"]:
        out["reset_token"] = serializer().dumps(email, salt="reset-pw")
    return jsonify(out)

@bp.post("/reset-password")
def reset():
    d = request.get_json(silent=True) or {}
    if not valid_password(d.get("password")):
        return err("Password must be 8+ characters with letters and numbers.")
    try:
        email = serializer().loads(d.get("token", ""), salt="reset-pw", max_age=3600)
    except (BadSignature, SignatureExpired):
        return err("Invalid or expired token.")
    current_app.db.users.update_one({"email": email}, {"$set": {"password_hash": hash_pw(d["password"]), "updated_at": now()}})
    return jsonify(message="Password updated.")

@bp.get("/me")
@jwt_required()
def me():
    u = current_user()
    return (jsonify(user=public_user(u)) if u else err("User not found.", 404))

@bp.put("/me")
@jwt_required()
def update_me():
    d = request.get_json(silent=True) or {}
    u = current_user()
    if not u:
        return err("User not found.", 404)
    upd = {k: d[k] for k in PROFILE_FIELDS if k in d}
    if "age_group" in upd and upd["age_group"] not in AGE_GROUPS - {"under_13"}:
        return err("Invalid age group.")
    if isinstance(d.get("consents"), dict):
        for k in ("ai_sensitive_data", "menstrual_tracking", "wellness_tracking", "copilot_memory", "journal_tracking", "health_record_tracking"):
            if k in d["consents"]:
                if not isinstance(d["consents"][k], bool):
                    return err("Consent must be a true or false choice.")
                upd[f"consents.{k}"] = d["consents"][k]
    upd["updated_at"] = now()
    current_app.db.users.update_one({"_id": u["_id"]}, {"$set": upd})
    return jsonify(user=public_user(current_user()))

@bp.get("/me/export")
@jwt_required()
def export_data():
    u = current_user()
    if not u:
        return err("User not found.", 404)
    uid = str(u["_id"])
    data = {"user": public_user(u)}
    for c in USER_COLLECTIONS:
        data[c] = [{k: (str(v) if k == "_id" else v) for k, v in doc.items()} for doc in current_app.db[c].find({"user_id": uid})]
    return current_app.response_class(
        __import__("json").dumps(data, default=str), mimetype="application/json")

@bp.delete("/me")
@jwt_required()
def delete_me():
    u = current_user()
    if not u:
        return err("User not found.", 404)
    if not check_pw(str((request.get_json(silent=True) or {}).get("password", "")), u.get("password_hash", "")):
        return err("Password confirmation required.", 401)
    uid = str(u["_id"])
    for c in USER_COLLECTIONS:
        current_app.db[c].delete_many({"user_id": uid})
    current_app.db.users.delete_one({"_id": u["_id"]})
    return jsonify(message="Account and all personal data permanently deleted.")

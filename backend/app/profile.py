import re
from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from .auth import AGE_GROUPS, err, now
from .plans import generate_plan

bp = Blueprint("profile", __name__)
EXPERIENCE = {"complete_beginner", "beginner", "intermediate", "advanced"}
GOALS = {"improve_strength", "improve_stamina", "improve_flexibility", "build_consistency", "improve_mobility", "general_wellness"}
LOCATIONS = {"gym", "home", "both"}
EQUIPMENT = {"dumbbells", "bands", "bench", "machines", "barbell", "stationary_bike", "treadmill", "mat"}
PREFS = {"strength", "cardio", "yoga", "mobility", "stretching", "walking", "cycling"}
DIETS = {"vegetarian", "non_vegetarian", "vegan", "eggetarian"}
CUISINES = {"indian", "south_indian", "other"}
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")

def subset(d, key, allowed, required=False):
    v = d.get(key, [])
    if not isinstance(v, list) or not set(v) <= allowed or (required and not v):
        raise ValueError(f"Invalid {key.replace('_', ' ')}.")
    return sorted(set(v))

def validate(d):
    out = {}
    if d.get("experience") not in EXPERIENCE: raise ValueError("Choose your fitness experience.")
    out["experience"] = d["experience"]
    out["goals"] = subset(d, "goals", GOALS, True)
    days = d.get("days")
    if not isinstance(days, list) or not days or not all(isinstance(x, int) and 0 <= x <= 6 for x in days):
        raise ValueError("Choose your workout days.")
    if len(set(days)) > 6: raise ValueError("Choose up to 6 days so you keep at least one rest day.")
    out["days"] = sorted(set(days))
    dur = d.get("duration")
    if not isinstance(dur, int) or not 10 <= dur <= 120: raise ValueError("Workout duration must be 10–120 minutes.")
    out["duration"] = dur
    if d.get("location") not in LOCATIONS: raise ValueError("Choose where you will work out.")
    out["location"] = d["location"]
    out["equipment"] = subset(d, "equipment", EQUIPMENT)
    out["exercise_prefs"] = subset(d, "exercise_prefs", PREFS)
    out["diet"] = subset(d, "diet", DIETS)
    out["cuisines"] = subset(d, "cuisines", CUISINES)
    out["limitations"] = str(d.get("limitations", ""))[:500].strip()
    al = d.get("allergies", [])
    if not isinstance(al, list) or len(al) > 15: raise ValueError("Invalid allergies.")
    out["allergies"] = [str(a).strip()[:40] for a in al if str(a).strip()]
    for k in ("bedtime", "wake_time"):
        if not TIME_RE.match(str(d.get(k, ""))): raise ValueError("Sleep times must look like 22:30.")
        out[k] = d[k]
    out["cycle_tracking"] = d.get("cycle_tracking") is True
    return out

@bp.post("/onboarding")
@jwt_required()
def onboarding():
    d = request.get_json(silent=True) or {}
    try:
        clean = validate(d)
    except ValueError as e:
        return err(str(e))
    from bson import ObjectId
    uid = get_jwt_identity()
    db = current_app.db
    user = db.users.find_one({"_id": ObjectId(uid)})
    age = d.get("age_group", user.get("age_group"))
    if age not in AGE_GROUPS - {"under_13"}: return err("Choose a valid age group.")
    upd = {"onboarded": True, "age_group": age, "updated_at": now()}
    if str(d.get("name", "")).strip(): upd["name"] = str(d["name"]).strip()[:80]
    upd["consents.menstrual_tracking"] = clean["cycle_tracking"]
    db.users.update_one({"_id": user["_id"]}, {"$set": upd})
    db.user_profiles.update_one({"user_id": uid}, {"$set": {**clean, "updated_at": now()}, "$setOnInsert": {"created_at": now()}}, upsert=True)
    db.workout_plans.update_many({"user_id": uid, "status": "active"}, {"$set": {"status": "archived"}})
    plan = generate_plan(clean, age)
    plan.update(user_id=uid, created_at=now())
    db.workout_plans.insert_one(plan)
    return jsonify(profile=clean, plan=_pub(plan)), 201

def _pub(doc):
    return {k: v for k, v in doc.items() if k not in ("_id", "user_id", "created_at")}

@bp.get("")
@jwt_required()
def get_profile():
    p = current_app.db.user_profiles.find_one({"user_id": get_jwt_identity()}, {"_id": 0, "user_id": 0, "created_at": 0, "updated_at": 0})
    return jsonify(profile=p)

@bp.get("/plan")
@jwt_required()
def get_plan():
    plan = current_app.db.workout_plans.find_one({"user_id": get_jwt_identity(), "status": "active"})
    return jsonify(plan=_pub(plan) if plan else None)

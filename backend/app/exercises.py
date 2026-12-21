import re
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from .auth import err, now

bp = Blueprint("exercises", __name__)
LITE = {"_id": 0, "slug": 1, "name": 1, "muscle_groups": 1, "difficulty": 1, "equipment": 1, "type": 1, "location": 1}

def favs():
    p = current_app.db.user_preferences.find_one({"user_id": get_jwt_identity()}) or {}
    return set(p.get("favorites", []))

@bp.get("")
@jwt_required()
def list_exercises():
    a, q = request.args, {}
    if a.get("q"):
        rx = {"$regex": re.escape(a["q"][:50]), "$options": "i"}
        q["$or"] = [{"name": rx}, {"muscle_groups": rx}]
    for k in ("difficulty", "equipment", "type"):
        if a.get(k): q[k] = a[k]
    if a.get("muscle"): q["muscle_groups"] = a["muscle"]
    if a.get("location") in ("home", "gym"): q["location"] = {"$in": [a["location"], "both"]}
    f = favs()
    if a.get("favorites") == "1": q["slug"] = {"$in": list(f)}
    items = list(current_app.db.exercises.find(q, LITE).sort("name", 1))
    for i in items: i["favorite"] = i["slug"] in f
    return jsonify(exercises=items)

@bp.get("/meta")
@jwt_required()
def meta():
    d = current_app.db.exercises
    return jsonify(muscles=sorted(d.distinct("muscle_groups")), difficulties=["beginner", "intermediate", "advanced"],
                   equipment=sorted(d.distinct("equipment")), types=sorted(d.distinct("type")))

@bp.get("/<slug>")
@jwt_required()
def detail(slug):
    e = current_app.db.exercises.find_one({"slug": slug}, {"_id": 0})
    if not e: return err("Exercise not found.", 404)
    e["favorite"] = slug in favs()
    return jsonify(exercise=e)

@bp.route("/<slug>/favorite", methods=["POST", "DELETE"])
@jwt_required()
def favorite(slug):
    db = current_app.db
    if not db.exercises.find_one({"slug": slug}): return err("Exercise not found.", 404)
    op = {"$addToSet": {"favorites": slug}} if request.method == "POST" else {"$pull": {"favorites": slug}}
    db.user_preferences.update_one({"user_id": get_jwt_identity()}, {**op, "$set": {"updated_at": now()}, "$setOnInsert": {"created_at": now()}}, upsert=True)
    return jsonify(favorite=request.method == "POST")

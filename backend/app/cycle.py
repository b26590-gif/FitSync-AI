"""Optional menstrual journal. All records are scoped to the authenticated user."""
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from functools import wraps
from statistics import median
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required
from .auth import current_user, err, now

bp = Blueprint("cycle", __name__)
FLOW = {"not_recorded", "spotting", "light", "moderate", "heavy"}
SYMPTOMS = {"cramps", "headache", "bloating", "fatigue", "backache", "nausea", "tenderness"}
ENERGY = {"not_recorded", "low", "okay", "high"}
MOOD = {"not_recorded", "calm", "happy", "neutral", "low", "irritable", "anxious"}
SLEEP = {"not_recorded", "poor", "okay", "good"}


def private(fn):
    @wraps(fn)
    @jwt_required()
    def wrapped(*args, **kwargs):
        user = current_user()
        if not user:
            return err("Account not found.", 404)
        if not user.get("consents", {}).get("menstrual_tracking"):
            return err("Enable optional period tracking first.", 403)
        return fn(str(user["_id"]), *args, **kwargs)
    return wrapped


def parse_date(value, past=False):
    if not isinstance(value, str):
        raise ValueError("Choose a valid date.")
    try:
        result = date.fromisoformat(value)
    except ValueError:
        raise ValueError("Choose a valid date.") from None
    if result.isoformat() != value or result.year < 1900 or result.year > 2100:
        raise ValueError("Choose a valid date.")
    # A client may be one local calendar day ahead of UTC.
    if past and result > datetime.now(timezone.utc).date() + timedelta(days=1):
        raise ValueError("Journal dates cannot be in the future.")
    return result


def json_body():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise ValueError("Send a valid journal entry.")
    return body


def public(doc):
    return {**{k: v for k, v in doc.items() if k not in {"_id", "user_id", "created_at", "updated_at"}},
            "id": str(doc["_id"])}


def estimate(periods):
    # Calendar arithmetic only, not a health assessment or fertility prediction.
    starts = sorted(date.fromisoformat(p["start_date"]) for p in periods)[-7:]
    gaps = [(b - a).days for a, b in zip(starts, starts[1:])]
    if len(gaps) < 2 or periods[0].get("end_date") is None:
        return None
    interval = round(median(gaps))
    value = starts[-1] + timedelta(days=interval)
    if value < datetime.now(timezone.utc).date():
        return None
    return {"date": value.isoformat(), "recorded_intervals": len(gaps)}


@bp.get("")
@private
def overview(uid):
    month = request.args.get("month", datetime.now(timezone.utc).strftime("%Y-%m"))
    try:
        start = parse_date(month + "-01")
        today = parse_date(request.args.get("today", datetime.now(timezone.utc).date().isoformat()), past=True)
    except ValueError as exc:
        return err(str(exc))
    end = start.replace(day=monthrange(start.year, start.month)[1])
    periods = list(current_app.db.cycle_logs.find({"user_id": uid}).sort("start_date", -1))
    symptoms = current_app.db.symptom_logs.find({"user_id": uid, "date": {
        "$gte": start.isoformat(), "$lte": end.isoformat()}}).sort("date", -1)
    today_entry = current_app.db.symptom_logs.find_one({"user_id": uid, "date": today.isoformat()})
    return jsonify(periods=[public(p) for p in periods], symptoms=[public(s) for s in symptoms],
                   today_entry=public(today_entry) if today_entry else None, estimate=estimate(periods))


def period_data(uid, period_id=None):
    d = json_body()
    start = parse_date(d.get("start_date"), past=True)
    end = parse_date(d["end_date"], past=True) if d.get("end_date") not in (None, "") else None
    if end and end < start:
        raise ValueError("End date must be on or after the start date.")
    query = {"user_id": uid, "start_date": {"$lte": (end or date(2100, 12, 31)).isoformat()},
             "$or": [{"end_date": None}, {"end_date": {"$gte": start.isoformat()}}]}
    if period_id:
        query["_id"] = {"$ne": period_id}
    if current_app.db.cycle_logs.find_one(query):
        raise ValueError("This period overlaps another entry. Edit or finish the existing entry first.")
    return {"start_date": start.isoformat(), "end_date": end.isoformat() if end else None,
            "updated_at": now()}


def owned_period(uid, raw_id):
    if not ObjectId.is_valid(raw_id):
        return None
    return current_app.db.cycle_logs.find_one({"_id": ObjectId(raw_id), "user_id": uid})


@bp.post("/periods")
@private
def create_period(uid):
    try:
        fields = period_data(uid)
    except ValueError as exc:
        return err(str(exc))
    fields.update(user_id=uid, created_at=now())
    fields["_id"] = current_app.db.cycle_logs.insert_one(fields).inserted_id
    return jsonify(period=public(fields)), 201


@bp.put("/periods/<period_id>")
@private
def update_period(uid, period_id):
    old = owned_period(uid, period_id)
    if not old:
        return err("Period entry not found.", 404)
    try:
        fields = period_data(uid, old["_id"])
    except ValueError as exc:
        return err(str(exc))
    current_app.db.cycle_logs.update_one({"_id": old["_id"], "user_id": uid}, {"$set": fields})
    return jsonify(period=public({**old, **fields}))


@bp.delete("/periods/<period_id>")
@private
def delete_period(uid, period_id):
    doc = owned_period(uid, period_id)
    if not doc:
        return err("Period entry not found.", 404)
    current_app.db.cycle_logs.delete_one({"_id": doc["_id"], "user_id": uid})
    return jsonify(message="Period entry deleted.")


@bp.put("/symptoms/<entry_date>")
@private
def save_symptoms(uid, entry_date):
    try:
        parse_date(entry_date, past=True)
        body = json_body()
        fields = {}
        for key, allowed in (("flow", FLOW), ("energy", ENERGY), ("mood", MOOD), ("sleep", SLEEP)):
            value = body.get(key, "not_recorded")
            if not isinstance(value, str) or value not in allowed:
                raise ValueError(f"Choose a valid {key} option.")
            fields[key] = value
        symptoms = body.get("symptoms", [])
        if not isinstance(symptoms, list) or not all(isinstance(s, str) and s in SYMPTOMS for s in symptoms):
            raise ValueError("Choose symptoms from the available options.")
        notes = body.get("notes", "")
        if not isinstance(notes, str) or len(notes) > 500:
            raise ValueError("Notes must be at most 500 characters.")
        fields.update(symptoms=sorted(set(symptoms)), notes=notes.strip(), updated_at=now())
    except ValueError as exc:
        return err(str(exc))
    key = {"user_id": uid, "date": entry_date}
    current_app.db.symptom_logs.update_one(key, {"$set": fields, "$setOnInsert": {"created_at": now()}}, upsert=True)
    return jsonify(entry=public(current_app.db.symptom_logs.find_one(key)))


@bp.delete("/symptoms/<entry_date>")
@private
def delete_symptoms(uid, entry_date):
    try:
        parse_date(entry_date)
    except ValueError as exc:
        return err(str(exc))
    current_app.db.symptom_logs.delete_one({"user_id": uid, "date": entry_date})
    return jsonify(message="Check-in deleted.")


@bp.delete("/data")
@jwt_required()
def erase():
    # Deletion is available even when tracking is disabled.
    user = current_user()
    if not user:
        return err("Account not found.", 404)
    uid = str(user["_id"])
    current_app.db.cycle_logs.delete_many({"user_id": uid})
    current_app.db.symptom_logs.delete_many({"user_id": uid})
    return jsonify(message="All period and symptom records deleted.")

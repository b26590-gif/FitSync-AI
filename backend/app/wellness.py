"""Optional hydration, sleep and recovery journals; no medical assessments or targets."""
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from flask import Blueprint, current_app, jsonify
from .wellness_common import authenticated, parse_date, date_range, body, choice, text_value, public, between, upsert, now

bp = Blueprint("wellness", __name__)
QUALITY = {"not_recorded", "restful", "okay", "restless"}
ENERGY = {"not_recorded", "low", "okay", "good"}
SORENESS = {"not_recorded", "none", "mild", "uncomfortable"}
STRESS = {"not_recorded", "calm", "some", "high"}
MOOD = {"not_recorded", "good", "neutral", "low", "mixed"}
KINDS = {"glass", "bottle", "cup", "other"}
COLLECTIONS = {"hydration": ["hydration_logs"], "sleep": ["sleep_logs"], "recovery": ["recovery_logs"], "all": ["hydration_logs", "sleep_logs", "recovery_logs"]}

def time_value(value):
    if not isinstance(value, str):
        raise ValueError("Choose a valid time.")
    try:
        t = datetime.strptime(value, "%H:%M").time()
    except ValueError:
        raise ValueError("Choose a valid time.") from None
    if t.strftime("%H:%M") != value:
        raise ValueError("Choose a valid time.")
    return t

@bp.get("/hydration")
@authenticated(consent=True)
def hydration(uid):
    start, end = date_range(past=True)
    entries = current_app.db.hydration_logs.find(between(uid, start, end)).sort([("date", -1), ("time", -1), ("created_at", -1)])
    return jsonify(entries=[public(r) for r in entries])

@bp.post("/hydration")
@authenticated(consent=True)
def add_drink(uid):
    d = body()
    day = parse_date(d.get("date"), past=True).isoformat()
    t = time_value(d.get("time")).strftime("%H:%M")
    ml = d.get("ml")
    if ml is not None and (type(ml) is not int or not 1 <= ml <= 2000):
        raise ValueError("Enter a valid recorded amount in millilitres, or leave it blank.")
    item = {"user_id": uid, "date": day, "time": t, "kind": choice(d.get("kind"), KINDS), "ml": ml, "created_at": now()}
    item["_id"] = current_app.db.hydration_logs.insert_one(item).inserted_id
    return jsonify(entry=public(item)), 201

@bp.delete("/hydration/<entry_id>")
@authenticated(consent=True)
def remove_drink(uid, entry_id):
    if not ObjectId.is_valid(entry_id):
        return jsonify(error="Entry not found."), 404
    result = current_app.db.hydration_logs.delete_one({"user_id": uid, "_id": ObjectId(entry_id)})
    if not result.deleted_count:
        return jsonify(error="Entry not found."), 404
    return jsonify(message="Water entry deleted.")

@bp.get("/sleep")
@authenticated(consent=True)
def sleep_and_recovery(uid):
    start, end = date_range(past=True)
    query = between(uid, start, end)
    return jsonify(sleep=[public(r) for r in current_app.db.sleep_logs.find(query).sort("date", -1)],
                   recovery=[public(r) for r in current_app.db.recovery_logs.find(query).sort("date", -1)])

@bp.put("/sleep/<day>")
@authenticated(consent=True)
def save_sleep(uid, day):
    wake_day = parse_date(day, past=True)
    d = body()
    bed, wake = d.get("bedtime"), d.get("wake_time")
    if bool(bed) != bool(wake):
        raise ValueError("Enter both sleep times, or leave both blank.")
    duration = None
    if bed and wake:
        b, w = time_value(bed), time_value(wake)
        if b == w:
            raise ValueError("Choose distinct bedtime and wake times.")
        bed_day = wake_day - timedelta(days=1) if b > w else wake_day
        duration = int((datetime.combine(wake_day, w) - datetime.combine(bed_day, b)).total_seconds() // 60)
    else:
        bed = wake = None
    fields = {"bedtime": bed, "wake_time": wake, "duration_minutes": duration,
              "quality": choice(d.get("quality", "not_recorded"), QUALITY),
              "notes": text_value(d.get("notes", ""), 500)}
    return jsonify(entry=upsert(current_app.db.sleep_logs, {"user_id": uid, "date": day}, fields))

@bp.put("/recovery/<day>")
@authenticated(consent=True)
def save_recovery(uid, day):
    parse_date(day, past=True)
    d = body()
    fields = {key: choice(d.get(key, "not_recorded"), values) for key, values in
              (("energy", ENERGY), ("soreness", SORENESS), ("stress", STRESS), ("mood", MOOD))}
    fields["notes"] = text_value(d.get("notes", ""), 500)
    return jsonify(entry=upsert(current_app.db.recovery_logs, {"user_id": uid, "date": day}, fields))

@bp.delete("/sleep/<day>")
@authenticated(consent=True)
def delete_sleep(uid, day):
    parse_date(day)
    current_app.db.sleep_logs.delete_one({"user_id": uid, "date": day})
    return jsonify(message="Sleep entry deleted.")

@bp.delete("/recovery/<day>")
@authenticated(consent=True)
def delete_recovery(uid, day):
    parse_date(day)
    current_app.db.recovery_logs.delete_one({"user_id": uid, "date": day})
    return jsonify(message="Recovery entry deleted.")

@bp.delete("/data/<kind>")
@authenticated()
def clear(uid, kind):
    # Allow clearing the journals even after consent is withdrawn.
    if kind not in COLLECTIONS:
        return jsonify(error="Unknown journal."), 404
    for collection in COLLECTIONS[kind]:
        current_app.db[collection].delete_many({"user_id": uid})
    return jsonify(message="Selected journal data deleted.")

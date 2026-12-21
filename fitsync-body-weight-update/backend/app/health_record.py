"""Optional private latest health-visit measurement.

This is a single-record storage feature, not a weigh-in history, target,
recommendation, or input to exercise/food scheduling.
"""
import re
from decimal import Decimal
from flask import Blueprint, current_app, jsonify
from pymongo.errors import DuplicateKeyError
from .auth import current_user, now
from .wellness_common import authenticated, body, choice, parse_date

bp = Blueprint("health_record", __name__)
MEASUREMENT = re.compile(r"^[0-9]{1,4}(?:\.[0-9]{1,2})?$")

def enabled():
    user = current_user()
    return bool(user and user.get("consents", {}).get("health_record_tracking"))

def project_record(row):
    if row is None:
        return None
    return {k: row[k] for k in ("date", "measurement", "unit", "source")}

@bp.get("")
@authenticated()
def get_record(uid):
    if not enabled():
        return jsonify(error="Enable the optional private health record first."), 403
    record = current_app.db.health_records.find_one({"user_id": uid})
    return jsonify(record=project_record(record))

@bp.put("")
@authenticated()
def save_record(uid):
    if not enabled():
        return jsonify(error="Enable the optional private health record first."), 403
    data = body()
    if set(data) != {"date", "measurement", "unit", "from_health_visit"}:
        raise ValueError("Send only the date, existing measurement, unit and health-visit confirmation.")
    if data.get("from_health_visit") is not True:
        raise ValueError("Only use a measurement you already have from a health visit.")
    day = parse_date(data.get("date"), past=True).isoformat()
    value = data.get("measurement")
    # Broad technical bounds reject invalid numeric payloads, not health/body norms.
    if not isinstance(value, str) or not MEASUREMENT.fullmatch(value) or not Decimal(0) < Decimal(value) <= Decimal(9999):
        raise ValueError("Enter a positive recorded measurement with up to two decimal places.")
    unit = choice(data.get("unit"), {"kg", "lb"})
    fields = {"date": day, "measurement": value, "unit": unit, "source": "health_visit"}
    key = {"user_id": uid}
    col = current_app.db.health_records
    update = {"$set": {**fields, "updated_at": now()}, "$setOnInsert": {"created_at": now()}}
    try:
        col.update_one(key, update, upsert=True)
    except DuplicateKeyError:
        # Unique user_id allows a single current record even under concurrent requests.
        col.update_one(key, {"$set": {**fields, "updated_at": now()}})
    return jsonify(record=project_record(col.find_one(key)))

@bp.delete("")
@authenticated()
def delete_record(uid):
    # Deletion remains possible even when the feature is disabled.
    current_app.db.health_records.delete_many({"user_id": uid})
    return jsonify(message="Private health record deleted.")

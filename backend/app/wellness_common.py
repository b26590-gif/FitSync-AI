"""Validation and authorization helpers for Phase 6."""
from datetime import date, datetime, timedelta, timezone
from functools import wraps
from flask import request, jsonify
from flask_jwt_extended import jwt_required
from .auth import current_user, err, now

def authenticated(consent=False):
    def decorate(fn):
        @wraps(fn)
        @jwt_required()
        def wrapped(*args, **kwargs):
            user = current_user()
            if not user:
                return err("Account not found.", 404)
            if consent and not user.get("consents", {}).get("wellness_tracking"):
                return err("Enable optional wellness tracking first.", 403)
            try:
                return fn(str(user["_id"]), *args, **kwargs)
            except ValueError as e:
                return err(str(e))
        return wrapped
    return decorate

def parse_date(value, past=False):
    if not isinstance(value, str):
        raise ValueError("Choose a valid date.")
    try:
        d = date.fromisoformat(value)
    except ValueError:
        raise ValueError("Choose a valid date.") from None
    if d.isoformat() != value or not 1900 <= d.year <= 2100:
        raise ValueError("Choose a valid date.")
    # UTC + one day accommodates local calendar dates.
    if past and d > datetime.now(timezone.utc).date() + timedelta(days=1):
        raise ValueError("Journal entries cannot be dated in the future.")
    return d

def date_range(max_days=31, past=False):
    today = datetime.now(timezone.utc).date().isoformat()
    start = parse_date(request.args.get("start", today), past)
    end = parse_date(request.args.get("end", today), past)
    if end < start or (end - start).days >= max_days:
        raise ValueError(f"Choose a date range of at most {max_days} days.")
    return start.isoformat(), end.isoformat()

def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValueError("Send a valid entry.")
    return data

def text_value(value, max_len=500, required=False):
    if not isinstance(value, str) or len(value.strip()) > max_len or (required and not value.strip()):
        raise ValueError(f"Enter valid text up to {max_len} characters.")
    return value.strip()

def choice(value, allowed):
    if not isinstance(value, str) or value not in allowed:
        raise ValueError("Choose an available option.")
    return value

def public(doc):
    return {**{k: v for k, v in doc.items() if k not in {"_id", "user_id", "created_at", "updated_at"}},
            "id": str(doc["_id"])}

def between(uid, start, end):
    return {"user_id": uid, "date": {"$gte": start, "$lte": end}}

def upsert(collection, key, fields):
    collection.update_one(key, {"$set": {**fields, "updated_at": now()}, "$setOnInsert": {"created_at": now()}}, upsert=True)
    return public(collection.find_one(key))

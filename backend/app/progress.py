"""Read-only summaries of actual logged sessions. No targets or automatic increases."""
from datetime import date
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required
from .auth import current_user, err

bp = Blueprint("progress", __name__)

@bp.get("")
@jwt_required()
def history():
    user = current_user()
    if not user:
        return err("Account not found.", 404)
    try:
        start = date.fromisoformat(request.args.get("start", ""))
        end = date.fromisoformat(request.args.get("end", ""))
        if end < start or (end - start).days > 365:
            raise ValueError()
    except ValueError:
        return err("Choose a date range of up to 366 days.")
    uid = str(user["_id"])
    query = {"user_id": uid, "date": {"$gte": start.isoformat(), "$lte": end.isoformat()}}
    sessions = list(current_app.db.workout_sessions.find({**query, "status": {"$in": ["completed", "skipped"]}}).sort("date", -1))
    logs = list(current_app.db.exercise_logs.find(query).sort("date", -1))
    completed = [s for s in sessions if s["status"] == "completed"]
    done_ids = {str(s["_id"]) for s in completed}
    logs = [l for l in logs if l.get("session_id") in done_ids]
    return jsonify(
        completed=len(completed),
        skipped=len(sessions)-len(completed),
        sessions=[{"id": str(s["_id"]), "title": s["title"], "date": s["date"], "status": s["status"],
                   "duration_s": s.get("summary", {}).get("duration_s"),
                   "energy": s.get("summary", {}).get("energy")} for s in sessions],
        exercises=[{"id": str(l["_id"]), "name": l["name"], "date": l["date"],
                    "sets": l.get("sets", []), "difficulty": l.get("difficulty"),
                    "pain": l.get("pain", False), "discomfort": l.get("discomfort", False)}
                   for l in logs if l.get("completed") and not l.get("skipped")])

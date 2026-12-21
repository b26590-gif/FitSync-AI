from datetime import date, timedelta
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from .auth import err, now

bp = Blueprint("workouts", __name__)
SKIP_REASONS = {"tired", "busy", "unwell", "injury", "period_discomfort", "low_energy", "other"}
DIFFICULTY = {"easy", "right", "hard"}

def db(): return current_app.db
def day(s):
    try: return date.fromisoformat(str(s))
    except ValueError: raise ValueError("Dates must look like 2026-12-31.")
def pub(s):
    o = {k: v for k, v in s.items() if k not in ("_id", "user_id", "plan_id", "created_at")}
    o["id"] = str(s["_id"]); return o
def find(sid):
    try: return db().workout_sessions.find_one({"_id": ObjectId(sid), "user_id": get_jwt_identity()})
    except Exception: return None
def active_plan(uid): return db().workout_plans.find_one({"user_id": uid, "status": "active"})

def materialize(uid, start, end):
    plan = active_plan(uid)
    if not plan or plan.get("paused"): return
    pid, d = str(plan["_id"]), max(start, plan["created_at"].date())
    have = {s["origin_date"] for s in db().workout_sessions.find({"user_id": uid, "plan_id": pid, "origin_date": {"$gte": d.isoformat(), "$lte": end.isoformat()}})}
    tmpl = {t["day"]: t for t in plan["template"]}
    while d <= end:
        t = tmpl[d.weekday()]
        if t["type"] != "rest" and d.isoformat() not in have:
            db().workout_sessions.insert_one({"user_id": uid, "plan_id": pid, "origin_date": d.isoformat(), "date": d.isoformat(), "type": t["type"],
                "title": t["title"], "duration": t["duration"], "why": t["why"], "warmup": t.get("warmup", ""),
                "exercises": [{**e, "skipped": False} for e in t["exercises"]], "status": "planned", "created_at": now()})
        d += timedelta(days=1)

@bp.get("")
@jwt_required()
def list_sessions():
    uid = get_jwt_identity()
    try: s, e = day(request.args.get("start")), day(request.args.get("end"))
    except ValueError as x: return err(str(x))
    if e < s or (e - s).days > 62: return err("Choose a range of up to 62 days.")
    materialize(uid, s, e)
    docs = db().workout_sessions.find({"user_id": uid, "date": {"$gte": s.isoformat(), "$lte": e.isoformat()}}).sort("date", 1)
    plan = active_plan(uid)
    return jsonify(sessions=[pub(d) for d in docs], plan_paused=bool(plan and plan.get("paused")))

@bp.get("/<sid>")
@jwt_required()
def get_session(sid):
    s = find(sid)
    if not s: return err("Workout not found.", 404)
    prev = {}
    for n in {e["name"] for e in s["exercises"]}:
        l = db().exercise_logs.find_one({"user_id": s["user_id"], "name": n, "completed": True, "session_id": {"$ne": sid}}, sort=[("created_at", -1)])
        if l: prev[n] = {"date": l["date"], "sets": l["sets"], "difficulty": l.get("difficulty")}
    return jsonify(session=pub(s), previous=prev)

def mutate(sid, fn):
    s = find(sid)
    if not s: return err("Workout not found.", 404)
    if s["status"] == "completed": return err("This workout is already completed.", 409)
    d = request.get_json(silent=True) or {}
    try: upd = fn(s, d)
    except ValueError as x: return err(str(x))
    upd["updated_at"] = now()
    db().workout_sessions.update_one({"_id": s["_id"]}, {"$set": upd})
    return jsonify(session=pub(find(sid)))

@bp.post("/<sid>/start")
@jwt_required()
def start(sid):
    return mutate(sid, lambda s, d: {"status": "in_progress"} if s["status"] != "skipped" else {"status": "in_progress"})

@bp.post("/<sid>/reschedule")
@jwt_required()
def reschedule(sid):
    def f(s, d): return {"date": day(d.get("date")).isoformat(), "status": "planned", "rescheduled_from": s["date"]}
    return mutate(sid, f)

@bp.post("/<sid>/skip")
@jwt_required()
def skip(sid):
    def f(s, d):
        if d.get("reason") not in SKIP_REASONS: raise ValueError("Choose a reason.")
        return {"status": "skipped", "skip_reason": d["reason"], "skip_note": str(d.get("note", ""))[:300]}
    return mutate(sid, f)

@bp.patch("/<sid>")
@jwt_required()
def customize(sid):
    def f(s, d):
        if not isinstance(d.get("duration"), int) or not 10 <= d["duration"] <= 120: raise ValueError("Duration must be 10–120 minutes.")
        return {"duration": d["duration"]}
    return mutate(sid, f)

@bp.post("/<sid>/replace")
@jwt_required()
def replace(sid):
    def f(s, d):
        ex, i = s["exercises"], d.get("index")
        if not isinstance(i, int) or not 0 <= i < len(ex): raise ValueError("Unknown exercise position.")
        if not db().exercises.find_one({"name": d.get("name")}): raise ValueError("Choose an exercise from the library.")
        ex[i] = {**ex[i], "replaced_from": ex[i].get("replaced_from", ex[i]["name"]), "name": d["name"]}
        return {"exercises": ex}
    return mutate(sid, f)

@bp.post("/<sid>/exercise-skip")
@jwt_required()
def exercise_skip(sid):
    def f(s, d):
        ex, i = s["exercises"], d.get("index")
        if not isinstance(i, int) or not 0 <= i < len(ex): raise ValueError("Unknown exercise position.")
        ex[i]["skipped"] = bool(d.get("skipped", True)); return {"exercises": ex}
    return mutate(sid, f)

def clean_log(e):
    if not isinstance(e, dict) or not str(e.get("name", "")).strip(): raise ValueError("Each exercise needs a name.")
    sets = e.get("sets", [])
    if not isinstance(sets, list) or len(sets) > 12: raise ValueError("Too many sets.")
    out = []
    for x in sets:
        reps, w, rest = x.get("reps", 0), x.get("weight"), x.get("rest_s", 0)
        if not isinstance(reps, int) or not 0 <= reps <= 500 or not isinstance(rest, int) or not 0 <= rest <= 1800 \
           or (w is not None and (not isinstance(w, (int, float)) or not 0 <= w <= 1000)): raise ValueError("Invalid set values.")
        out.append({"reps": reps, "weight": w, "rest_s": rest})
    diff = e.get("difficulty") or None
    if diff and diff not in DIFFICULTY: raise ValueError("Invalid difficulty.")
    return {"name": str(e["name"])[:80], "sets": out, "completed": bool(e.get("completed")), "skipped": bool(e.get("skipped")),
            "difficulty": diff, "discomfort": bool(e.get("discomfort")), "pain": bool(e.get("pain")), "note": str(e.get("note", ""))[:300]}

@bp.post("/<sid>/log")
@jwt_required()
def log(sid):
    def f(s, d):
        exs = d.get("exercises")
        if not isinstance(exs, list) or len(exs) > 20: raise ValueError("Invalid exercise list.")
        logs = [clean_log(e) for e in exs]
        dur, energy = d.get("duration_s", 0), d.get("energy")
        if not isinstance(dur, int) or not 0 <= dur <= 14400: raise ValueError("Invalid duration.")
        if energy is not None and (not isinstance(energy, int) or not 1 <= energy <= 5): raise ValueError("Energy must be 1–5.")
        for l in logs:
            db().exercise_logs.insert_one({**l, "user_id": s["user_id"], "session_id": sid, "date": s["date"], "created_at": now()})
        pain = [l["name"] for l in logs if l["pain"]]
        sets = [x for l in logs for x in l["sets"]]
        msg = ("You reported pain, so progression suggestions are paused. Consider a gentler option or a rest day, and check with a healthcare professional if it continues."
               if pain else "Nice work showing up. Rest, water and food help your body adapt.")
        summary = {"duration_s": dur, "exercises_done": sum(1 for l in logs if l["completed"]), "total_sets": len(sets),
                   "total_volume": sum(x["reps"] * (x["weight"] or 0) for x in sets), "pain_reported": pain, "energy": energy,
                   "note": str(d.get("note", ""))[:500], "message": msg, "progression_hold": bool(pain)}
        return {"status": "completed", "completed_at": now().isoformat(), "summary": summary}
    return mutate(sid, f)

@bp.post("/plan/pause")
@jwt_required()
def pause_plan():
    uid, paused = get_jwt_identity(), bool((request.get_json(silent=True) or {}).get("paused"))
    r = db().workout_plans.update_one({"user_id": uid, "status": "active"}, {"$set": {"paused": paused, "updated_at": now()}})
    return jsonify(paused=paused) if r.matched_count else err("No active plan.", 404)

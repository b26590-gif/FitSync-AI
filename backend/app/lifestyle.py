"""Phase 8 supportive habits, optional journal, and non-competitive achievements."""
from datetime import datetime, timezone
from bson import ObjectId
from flask import Blueprint, current_app, jsonify
from .auth import current_user, now
from .wellness_common import authenticated, body, choice, parse_date, date_range, between, public, upsert, text_value

bp=Blueprint("lifestyle",__name__)
HABITS={
    "rest":"Make time to rest",
    "meal_idea":"Plan a meal idea",
    "screen_break":"Take a screen break",
    "reflection":"Write a reflection",
    "prepare":"Prepare for tomorrow",
    "learn":"Read or learn something",
    "outside":"Spend time outdoors",
    "connect":"Check in with someone",
    "movement":"Choose comfortable movement",
}
MOODS={"not_recorded","good","neutral","low","mixed","calm"}
ENERGY={"not_recorded","low","okay","good"}
STRESS={"not_recorded","calm","some","high"}

def weekdays(value):
    if not isinstance(value,list) or not value or len(value)>7 or any(type(v) is not int or not 0<=v<=6 for v in value):
        raise ValueError("Select at least one valid weekday.")
    return sorted(set(value))

def boolean(value):
    if not isinstance(value,bool):
        raise ValueError("Choose true or false.")
    return value

def owner_doc(collection,uid,identifier):
    if not ObjectId.is_valid(identifier):
        return None
    return collection.find_one({"user_id":uid,"_id":ObjectId(identifier)})

def habit_rows(uid):
    return list(current_app.db.habits.find({"user_id":uid,"kind":{"$in":list(HABITS)}}).sort("created_at",1))

@bp.get("/habits")
@authenticated()
def habits(uid):
    start,end=date_range(max_days=62)
    rows=habit_rows(uid)
    ids=[str(r["_id"]) for r in rows]
    logs=current_app.db.habit_logs.find({**between(uid,start,end),"habit_id":{"$in":ids}}).sort("date",-1)
    return jsonify(templates=[{"kind":k,"title":v} for k,v in HABITS.items()],
                   habits=[{**public(r),"title":HABITS[r["kind"]]} for r in rows],logs=[public(r) for r in logs])

@bp.post("/habits")
@authenticated()
def create_habit(uid):
    d=body()
    kind=choice(d.get("kind"),HABITS)
    days=weekdays(d.get("days"))
    start=parse_date(d.get("start_date",datetime.now(timezone.utc).date().isoformat()),past=True).isoformat()
    db=current_app.db
    if db.habits.find_one({"user_id":uid,"kind":kind}):
        return jsonify(error="This habit is already in your list."),409
    item={"user_id":uid,"kind":kind,"days":days,"start_date":start,"paused":False,"created_at":now()}
    item["_id"]=db.habits.insert_one(item).inserted_id
    return jsonify(habit={**public(item),"title":HABITS[kind]}),201

@bp.put("/habits/<habit_id>")
@authenticated()
def update_habit(uid,habit_id):
    col=current_app.db.habits
    old=owner_doc(col,uid,habit_id)
    if not old or old.get("kind") not in HABITS:return jsonify(error="Habit not found."),404
    d=body()
    fields={}
    if "days" in d:fields["days"]=weekdays(d["days"])
    if "paused" in d:fields["paused"]=boolean(d["paused"])
    if not fields:raise ValueError("Choose a habit schedule or pause preference.")
    col.update_one({"user_id":uid,"_id":old["_id"]},{"$set":{**fields,"updated_at":now()}})
    return jsonify(habit={**public({**old,**fields}),"title":HABITS[old["kind"]]})

@bp.delete("/habits/<habit_id>")
@authenticated()
def remove_habit(uid,habit_id):
    db=current_app.db
    item=owner_doc(db.habits,uid,habit_id)
    if not item:return jsonify(error="Habit not found."),404
    db.habits.delete_one({"user_id":uid,"_id":item["_id"]})
    db.habit_logs.delete_many({"user_id":uid,"habit_id":habit_id})
    return jsonify(message="Habit and its history deleted.")

@bp.put("/habits/<habit_id>/log/<day>")
@authenticated()
def log_habit(uid,habit_id,day):
    selected=parse_date(day,past=True)
    db=current_app.db
    habit=owner_doc(db.habits,uid,habit_id)
    if not habit or habit.get("kind") not in HABITS:return jsonify(error="Habit not found."),404
    key={"user_id":uid,"habit_id":habit_id,"date":day}
    old=db.habit_logs.find_one(key)
    if day<habit["start_date"] or (not old and (habit.get("paused") or selected.weekday() not in habit["days"])):
        raise ValueError("This habit is not scheduled for that date.")
    status=choice(body().get("status"),{"done","skipped"})
    return jsonify(log=upsert(db.habit_logs,key,{"status":status}))

@bp.delete("/habits/<habit_id>/log/<day>")
@authenticated()
def clear_log(uid,habit_id,day):
    parse_date(day)
    if not owner_doc(current_app.db.habits,uid,habit_id):return jsonify(error="Habit not found."),404
    current_app.db.habit_logs.delete_one({"user_id":uid,"habit_id":habit_id,"date":day})
    return jsonify(message="Habit check-in cleared.")

def journal_enabled():
    user=current_user()
    return bool(user and user.get("consents",{}).get("journal_tracking"))

@bp.get("/journal")
@authenticated()
def journal(uid):
    if not journal_enabled():return jsonify(error="Enable optional wellness journaling first."),403
    start,end=date_range(past=True)
    entries=current_app.db.mood_logs.find(between(uid,start,end)).sort("date",-1)
    return jsonify(entries=[public(r) for r in entries])

@bp.put("/journal/<day>")
@authenticated()
def save_journal(uid,day):
    if not journal_enabled():return jsonify(error="Enable optional wellness journaling first."),403
    parse_date(day,past=True)
    d=body()
    fields={k:choice(d.get(k,"not_recorded"),allowed) for k,allowed in (("mood",MOODS),("energy",ENERGY),("stress",STRESS))}
    fields["reflection"]=text_value(d.get("reflection",""),1000)
    return jsonify(entry=upsert(current_app.db.mood_logs,{"user_id":uid,"date":day},fields))

@bp.delete("/journal/<day>")
@authenticated()
def delete_journal(uid,day):
    parse_date(day)
    current_app.db.mood_logs.delete_one({"user_id":uid,"date":day})
    return jsonify(message="Journal entry deleted.")

@bp.delete("/journal/data")
@authenticated()
def clear_journal(uid):
    current_app.db.mood_logs.delete_many({"user_id":uid})
    return jsonify(message="Wellness journal entries deleted.")

@bp.get("/achievements")
@authenticated()
def achievements(uid):
    # Small, descriptive feature-use badges. No volume, streak, speed or body targets.
    db=current_app.db
    earned=[
        ("calendar","Calendar organizer","Created a personal calendar event.",bool(db.calendar_events.find_one({"user_id":uid}))),
        ("routine","Routine explorer","Chose a supportive habit.",bool(db.habits.find_one({"user_id":uid,"kind":{"$in":list(HABITS)}}))),
        ("recipes","Recipe explorer","Saved a recipe idea to favorites.",bool(db.recipe_favorites.find_one({"user_id":uid}))),
        ("preferences","Personal touch","Saved copilot preferences.",bool(db.copilot_preferences.find_one({"user_id":uid}))),
    ]
    rest=db.habits.find_one({"user_id":uid,"kind":"rest"})
    earned.append(("rest","Making room for rest","Recorded choosing time to rest.",bool(rest and db.habit_logs.find_one({"user_id":uid,"habit_id":str(rest["_id"]),"status":"done"}))))
    # Badges are derived from existing records; deleting records removes related badges.
    return jsonify(badges=[{"id":key,"title":title,"description":description,"earned":ok} for key,title,description,ok in earned])

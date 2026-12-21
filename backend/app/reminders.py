"""Local in-app reminders. No push, email, background worker, or external delivery."""
from datetime import datetime, timezone, timedelta
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from .auth import now
from .wellness_common import authenticated, body, choice, parse_date, public, text_value, upsert
from .lifestyle import weekdays, boolean, owner_doc

bp=Blueprint("reminders",__name__)
TEMPLATES={
    "personal":"Personal reminder",
    "calendar":"Review my calendar",
    "meal_idea":"Review meal ideas",
    "rest":"Make time for rest",
    "journal":"Optional wellness reflection",
    "habit":"Review my supportive habits",
    "water_break":"Optional water break",
    "sleep":"Prepare for rest",
}
DEFAULTS={"enabled":False,"quiet_enabled":True,"quiet_start":"22:00","quiet_end":"07:00"}

def time_string(value):
    if not isinstance(value,str):raise ValueError("Choose a valid time.")
    try:t=datetime.strptime(value,"%H:%M").strftime("%H:%M")
    except ValueError:raise ValueError("Choose a valid time.") from None
    if t!=value:raise ValueError("Choose a valid time.")
    return t

def settings_for(uid):
    row=current_app.db.reminder_preferences.find_one({"user_id":uid}) or {}
    return {key:row.get(key,value) for key,value in DEFAULTS.items()}

def reminder_rows(uid):
    return list(current_app.db.notifications.find({"user_id":uid,"kind":"local_reminder"}).sort([("time",1),("created_at",1)]))

def fields_from(d,existing=None):
    old=existing or {}
    name=choice(d.get("template",old.get("template")),TEMPLATES)
    # Fixed wellness reminder titles; personal reminders may use a custom label.
    title=text_value(d.get("title",old.get("title",TEMPLATES[name])),80,required=True) if name=="personal" else TEMPLATES[name]
    return {"template":name,"title":title,"time":time_string(d.get("time",old.get("time"))),
            "days":weekdays(d.get("days",old.get("days"))),"active":boolean(d.get("active",old.get("active",True)))}

def get_reminder(uid,rid):
    r=owner_doc(current_app.db.notifications,uid,rid)
    return r if r and r.get("kind")=="local_reminder" else None

def quiet_at(settings,t):
    if not settings["quiet_enabled"]:return False
    start,end=settings["quiet_start"],settings["quiet_end"]
    return start<=t<end if start<end else t>=start or t<end

@bp.get("")
@authenticated()
def list_reminders(uid):
    return jsonify(settings=settings_for(uid),templates=[{"template":key,"title":value} for key,value in TEMPLATES.items()],
                   reminders=[public(r) for r in reminder_rows(uid)])

@bp.put("/preferences")
@authenticated()
def preferences(uid):
    d=body()
    if not d or not set(d)<=set(DEFAULTS):raise ValueError("Choose supported reminder preferences.")
    s=settings_for(uid)
    for key,v in d.items():s[key]=boolean(v) if key.endswith("enabled") else time_string(v)
    if s["quiet_enabled"] and s["quiet_start"]==s["quiet_end"]:raise ValueError("Choose distinct quiet-hour start and end times.")
    upsert(current_app.db.reminder_preferences,{"user_id":uid},s)
    return jsonify(settings=s)

@bp.post("")
@authenticated()
def create(uid):
    d=body()
    item={**fields_from(d),"start_date":parse_date(d.get("start_date",datetime.now(timezone.utc).date().isoformat()),past=True).isoformat(),
          "user_id":uid,"kind":"local_reminder","created_at":now()}
    if current_app.db.notifications.count_documents({"user_id":uid,"kind":"local_reminder"})>=50:raise ValueError("Remove a reminder before adding another.")
    item["_id"]=current_app.db.notifications.insert_one(item).inserted_id
    return jsonify(reminder=public(item)),201

@bp.put("/<rid>")
@authenticated()
def update(uid,rid):
    old=get_reminder(uid,rid)
    if not old:return jsonify(error="Reminder not found."),404
    fields=fields_from(body(),old)
    current_app.db.notifications.update_one({"user_id":uid,"_id":old["_id"]},{"$set":{**fields,"updated_at":now()}})
    return jsonify(reminder=public({**old,**fields}))

@bp.delete("/<rid>")
@authenticated()
def remove(uid,rid):
    old=get_reminder(uid,rid)
    if not old:return jsonify(error="Reminder not found."),404
    current_app.db.notifications.delete_one({"user_id":uid,"_id":old["_id"]})
    current_app.db.reminder_dismissals.delete_many({"user_id":uid,"reminder_id":rid})
    return jsonify(message="Reminder deleted.")

@bp.get("/due")
@authenticated()
def due(uid):
    selected=parse_date(request.args.get("date"),past=True)
    t=time_string(request.args.get("time"))
    today=datetime.now(timezone.utc).date()
    if abs((selected-today).days)>1:raise ValueError("Use your current local date.")
    s=settings_for(uid)
    if not s["enabled"] or quiet_at(s,t):return jsonify(due=[],enabled=s["enabled"],quiet=quiet_at(s,t))
    day=selected.isoformat()
    dismissed={r["reminder_id"] for r in current_app.db.reminder_dismissals.find({"user_id":uid,"date":day})}
    records=[public(r) for r in reminder_rows(uid) if r.get("active") and r.get("start_date","9999")<=day and selected.weekday() in r.get("days",[])
             and r.get("time","99:99")<=t and str(r["_id"]) not in dismissed]
    return jsonify(due=records,enabled=True,quiet=False)

@bp.post("/<rid>/dismiss")
@authenticated()
def dismiss(uid,rid):
    if not get_reminder(uid,rid):return jsonify(error="Reminder not found."),404
    selected=parse_date(body().get("date"),past=True)
    if abs((selected-datetime.now(timezone.utc).date()).days)>1:raise ValueError("Use your current local date.")
    key={"user_id":uid,"reminder_id":rid,"date":selected.isoformat()}
    current_app.db.reminder_dismissals.update_one(key,{"$setOnInsert":{"created_at":now()}},upsert=True)
    return jsonify(message="Reminder dismissed for this date.")

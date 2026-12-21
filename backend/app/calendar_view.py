"""Unified calendar view, personal events, and explicitly limited .ics export."""
from datetime import date, datetime, timedelta, timezone
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request, Response
from .auth import current_user, now
from .wellness_common import authenticated, body, choice, parse_date, date_range, between, public, text_value
from .lifestyle import HABITS, habit_rows, owner_doc
from .reminders import reminder_rows, settings_for, time_string

bp=Blueprint("calendar_view",__name__)
CATEGORIES={"personal","school","appointment","wellbeing"}

def date_list(start,end):
    day=date.fromisoformat(start); last=date.fromisoformat(end)
    while day<=last:
        yield day
        day+=timedelta(days=1)

def item(id,day,kind,title,status=None,path=None,start_time=None,end_time=None,**extra):
    return {"id":id,"date":day,"kind":kind,"title":title,"status":status,"path":path,"start_time":start_time,"end_time":end_time,**extra}

def workouts(uid,start,end):
    db=current_app.db
    active=db.workout_plans.find_one({"user_id":uid,"status":"active"})
    saved=list(db.workout_sessions.find(between(uid,start,end)).sort("created_at",1))
    results=[item("workout-"+str(r["_id"]),r["date"],"workout",r.get("title","Workout"),r.get("status","planned"),"/workouts") for r in saved]
    if not active or active.get("paused"):return results
    moved_or_created={r.get("origin_date") for r in db.workout_sessions.find({"user_id":uid,"plan_id":str(active["_id"]),"origin_date":{"$gte":start,"$lte":end}})}
    dates_with_sessions={r["date"] for r in saved}
    template={t.get("day"):t for t in active.get("template",[])}
    created=active.get("created_at")
    for day in date_list(start,end):
        key=day.isoformat()
        if key in moved_or_created or key in dates_with_sessions or isinstance(created,datetime) and day<created.date():continue
        t=template.get(day.weekday())
        if t:
            results.append(item("template-"+str(active["_id"])+"-"+key,key,"workout",t.get("title","Workout"),"rest_day" if t.get("type")=="rest" else "template","/workouts"))
    return results

def people_events(uid,start,end):
    return [item("personal-"+str(r["_id"]),r["date"],"personal",r["title"],r["category"],None,r.get("start_time"),r.get("end_time"),event_id=str(r["_id"]),notes=r.get("notes",""))
            for r in current_app.db.calendar_events.find(between(uid,start,end))]

def habits(uid,start,end):
    db=current_app.db
    rows=habit_rows(uid)
    ids=[str(r["_id"]) for r in rows]
    logs={(r["habit_id"],r["date"]):r["status"] for r in db.habit_logs.find({**between(uid,start,end),"habit_id":{"$in":ids}})}
    result=[]
    for day in date_list(start,end):
        key=day.isoformat()
        for h in rows:
            hid=str(h["_id"]);status=logs.get((hid,key))
            if status or (not h.get("paused") and h.get("start_date","9999")<=key and day.weekday() in h.get("days",[])):
                result.append(item("habit-"+hid+"-"+key,key,"habit",HABITS[h["kind"]],status or "optional","/habits"))
    return result

def reminder_events(uid,start,end):
    rows=reminder_rows(uid);enabled=settings_for(uid)["enabled"];result=[]
    for day in date_list(start,end):
        key=day.isoformat()
        for r in rows:
            if r.get("active") and r.get("start_date","9999")<=key and day.weekday() in r.get("days",[]):
                result.append(item("reminder-"+str(r["_id"])+"-"+key,key,"reminder",r["title"],"scheduled" if enabled else "notifications_off","/reminders",r["time"]))
    return result

def private_items(uid,start,end,consents,local_today):
    db=current_app.db; result=[]
    if consents.get("wellness_tracking"):
        for collection,title,path in (("hydration_logs","Water journal entry","/hydration"),("sleep_logs","Sleep journal entry","/sleep"),("recovery_logs","Recovery journal entry","/sleep")):
            days={r["date"] for r in db[collection].find(between(uid,start,end),{"date":1}) if r.get("date")}
            result += [item(collection+"-"+day,day,"private",title,"recorded",path) for day in days]
    if consents.get("journal_tracking"):
        days={r["date"] for r in db.mood_logs.find(between(uid,start,end),{"date":1}) if r.get("date")}
        result += [item("journal-"+day,day,"private","Wellness journal entry","recorded","/journal") for day in days]
    if consents.get("menstrual_tracking"):
        periods=list(db.cycle_logs.find({"user_id":uid,"start_date":{"$lte":end},"$or":[{"end_date":None},{"end_date":{"$gte":start}}]}))
        for day in date_list(start,end):
            key=day.isoformat()
            if any(p["start_date"]<=key<=(p.get("end_date") or local_today) for p in periods):
                result.append(item("cycle-"+key,key,"private","Recorded period","recorded","/period"))
    return result

@bp.get("")
@authenticated()
def calendar(uid):
    start,end=date_range(max_days=62)
    entries=people_events(uid,start,end)+workouts(uid,start,end)+habits(uid,start,end)+reminder_events(uid,start,end)
    entries += [item("meal-"+str(r["_id"]),r["date"],"meal",r.get("title","Meal idea"),r.get("slot"),"/nutrition") for r in current_app.db.meal_plans.find(between(uid,start,end))]
    if request.args.get("include_private")=="1":
        today=parse_date(request.args.get("today",datetime.now(timezone.utc).date().isoformat()),past=True).isoformat()
        entries+=private_items(uid,start,end,current_user().get("consents",{}),today)
    entries.sort(key=lambda e:(e["date"],e["start_time"] or "",e["kind"],e["title"]))
    return jsonify(entries=entries,start=start,end=end,private_overlay=request.args.get("include_private")=="1")

def event_fields(d):
    selected=parse_date(d.get("date")).isoformat()
    start=d.get("start_time") or None;end=d.get("end_time") or None
    if start is not None:start=time_string(start)
    if end is not None:end=time_string(end)
    if end and (not start or end<=start):raise ValueError("Choose an end time after the start time on the same day.")
    return {"date":selected,"title":text_value(d.get("title"),100,required=True),
            "category":choice(d.get("category","personal"),CATEGORIES),"start_time":start,"end_time":end,
            "notes":text_value(d.get("notes",""),300)}

@bp.post("/events")
@authenticated()
def create_event(uid):
    item_data={**event_fields(body()),"user_id":uid,"created_at":now()}
    item_data["_id"]=current_app.db.calendar_events.insert_one(item_data).inserted_id
    return jsonify(event=public(item_data)),201

@bp.put("/events/<eid>")
@authenticated()
def update_event(uid,eid):
    col=current_app.db.calendar_events;old=owner_doc(col,uid,eid)
    if not old:return jsonify(error="Event not found."),404
    fields=event_fields(body())
    col.update_one({"_id":old["_id"],"user_id":uid},{"$set":{**fields,"updated_at":now()}})
    return jsonify(event=public({**old,**fields}))

@bp.delete("/events/<eid>")
@authenticated()
def delete_event(uid,eid):
    col=current_app.db.calendar_events;old=owner_doc(col,uid,eid)
    if not old:return jsonify(error="Event not found."),404
    col.delete_one({"_id":old["_id"],"user_id":uid})
    return jsonify(message="Calendar event deleted.")

def ics_escape(value):
    return str(value).replace("\\","\\\\").replace("\r\n","\\n").replace("\r","\\n").replace("\n","\\n").replace(";","\\;").replace(",","\\,")

def fold(line):
    # RFC 5545 content line folding by UTF-8 bytes without splitting characters.
    lines=[]; current=""
    for char in line:
        if len((current+char).encode("utf-8"))>75:
            lines.append(current);current=" "+char
        else:current+=char
    lines.append(current)
    return "\r\n".join(lines)

@bp.get("/export")
@authenticated()
def export(uid):
    start,end=date_range(max_days=62)
    entries=people_events(uid,start,end)
    # Never export cycle, journals, meals, habits, reminders, notes or past workout results.
    if request.args.get("include_workouts")=="1":
        entries += [r for r in workouts(uid,start,end) if r["status"] in {"planned","template","rest_day"}]
    stamp=datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//FitSync AI//Calendar Export//EN","CALSCALE:GREGORIAN"]
    for entry in entries:
        d=entry["date"].replace("-","")
        lines+=["BEGIN:VEVENT","UID:"+ics_escape(entry["id"])+"@fitsync.local","DTSTAMP:"+stamp,"SUMMARY:"+ics_escape(entry["title"])]
        if entry.get("start_time"):
            lines.append("DTSTART:"+d+"T"+entry["start_time"].replace(":","")+"00")
            if entry.get("end_time"):lines.append("DTEND:"+d+"T"+entry["end_time"].replace(":","")+"00")
        else:
            lines.append("DTSTART;VALUE=DATE:"+d)
            lines.append("DTEND;VALUE=DATE:"+(date.fromisoformat(entry["date"])+timedelta(days=1)).strftime("%Y%m%d"))
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return Response("\r\n".join(fold(line) for line in lines)+"\r\n",mimetype="text/calendar",
                    headers={"Content-Disposition":"attachment; filename=fitsync-calendar.ics"})

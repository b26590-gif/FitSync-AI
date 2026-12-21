"""Phase 9: bounded, read-only summaries and private-by-default aggregate exports."""
import csv
from collections import Counter
from datetime import date, timedelta
from io import StringIO
from flask import Blueprint, current_app, jsonify, request, Response
from .auth import current_user
from .wellness_common import authenticated, date_range, between

bp=Blueprint("reports",__name__)
METRICS=("workout_sessions","meal_ideas","personal_events","habit_checkins")
SESSION_STATUSES=("completed","skipped")
HABIT_STATUSES=("done","skipped")
MAX_DAYS=92
HISTORY_PAGE_SIZE=15

def report_options():
    start,end=date_range(max_days=MAX_DAYS,past=True)
    group=request.args.get("group","week")
    if group not in ("week","month"):
        raise ValueError("Choose weekly or monthly grouping.")
    return start,end,group

def periods(start,end,group):
    """Calendar-aligned periods clipped to the requested inclusive date range."""
    cursor=date.fromisoformat(start)
    last=date.fromisoformat(end)
    result=[]
    while cursor<=last:
        if group=="week":
            stop=cursor+timedelta(days=6-cursor.weekday())
        else:
            next_month=date(cursor.year+1,1,1) if cursor.month==12 else date(cursor.year,cursor.month+1,1)
            stop=next_month-timedelta(days=1)
        stop=min(stop,last)
        result.append({"start":cursor.isoformat(),"end":stop.isoformat(),**dict.fromkeys(METRICS,0)})
        cursor=stop+timedelta(days=1)
    return result

def counts_by_date(collection,query,statuses=None):
    """Aggregate only date/status/count on the server; never load raw private notes."""
    q=dict(query)
    if statuses is not None:
        q["status"]={"$in":list(statuses)}
    key={"date":"$date"}
    if statuses is not None:key["status"]="$status"
    rows=collection.aggregate([{"$match":q},{"$group":{"_id":key,"count":{"$sum":1}}}])
    daily=Counter()
    status=Counter()
    for r in rows:
        d=r["_id"]["date"]
        daily[d]+=r["count"]
        if statuses is not None:status[r["_id"]["status"]]+=r["count"]
    return daily,{s:status[s] for s in statuses or []}

def overview(uid,start,end,group):
    db=current_app.db
    query=between(uid,start,end)
    series=periods(start,end,group)
    buckets={}
    for interval in series:
        day=date.fromisoformat(interval["start"])
        stop=date.fromisoformat(interval["end"])
        while day<=stop:
            buckets[day.isoformat()]=interval
            day+=timedelta(days=1)
    counts={}
    workout_status={}
    habit_choices={}
    sources=[
        ("workout_sessions",db.workout_sessions,SESSION_STATUSES),
        ("meal_ideas",db.meal_plans,None),
        ("personal_events",db.calendar_events,None),
        ("habit_checkins",db.habit_logs,HABIT_STATUSES),
    ]
    for metric,collection,statuses in sources:
        daily,breakdown=counts_by_date(collection,query,statuses)
        counts[metric]=sum(daily.values())
        for day,count in daily.items():
            if day in buckets:buckets[day][metric]+=count
        if metric=="workout_sessions":workout_status=breakdown
        if metric=="habit_checkins":habit_choices=breakdown
    return {"start":start,"end":end,"group":group,"counts":counts,
            "workout_status":workout_status,"habit_choices":habit_choices,
            "periods":series,
            "scope":"Saved records only. Workout counts include completed and skipped sessions; no unrecorded template days."}

def journal_category(collection,query,field,allowed):
    # Explicit projections prohibit free text and sensitive detail from entering the report.
    rows=collection.find(query,{"_id":0,"date":1,field:1})
    dates=set()
    values=Counter()
    for row in rows:
        dates.add(row["date"])
        v=row.get(field)
        if isinstance(v,str) and v in allowed:values[v]+=1
    return {"recorded_days":len(dates),"category":field,
            "values":{v:values[v] for v in allowed if values[v]}}

def journals(uid,start,end,consents):
    db=current_app.db
    q=between(uid,start,end)
    result={}
    if consents.get("wellness_tracking"):
        result["hydration"]={"recorded_days":len(db.hydration_logs.distinct("date",q))}
        result["sleep"]=journal_category(db.sleep_logs,q,"quality",("restful","okay","restless"))
        result["recovery"]=journal_category(db.recovery_logs,q,"energy",("low","okay","good"))
    if consents.get("journal_tracking"):
        result["reflection"]=journal_category(db.mood_logs,q,"mood",("calm","good","neutral","low","mixed"))
    # Never read menstrual data, body metrics, amounts, sleep times or private notes.
    return result

@bp.get("")
@authenticated()
def summary(uid):
    start,end,group=report_options()
    private=request.args.get("include_journals","0")
    if private not in ("0","1"):raise ValueError("Choose whether to show journal summaries.")
    result=overview(uid,start,end,group)
    result["journal_summary"]=journals(uid,start,end,current_user().get("consents",{})) if private=="1" else {}
    return jsonify(result)

@bp.get("/workouts")
@authenticated()
def history(uid):
    start,end=date_range(max_days=MAX_DAYS,past=True)
    status=request.args.get("status","all")
    if status not in ("all",*SESSION_STATUSES):raise ValueError("Choose a supported workout status.")
    try:
        page=int(request.args.get("page","1"))
        if not 1<=page<=10000:raise ValueError()
    except (ValueError,TypeError):raise ValueError("Choose a valid history page.") from None
    query={**between(uid,start,end),"status":{"$in":list(SESSION_STATUSES)} if status=="all" else status}
    collection=current_app.db.workout_sessions
    total=collection.count_documents(query)
    docs=collection.find(query,{"title":1,"date":1,"status":1}).sort([("date",-1),("_id",-1)]).skip((page-1)*HISTORY_PAGE_SIZE).limit(HISTORY_PAGE_SIZE)
    return jsonify(page=page,page_size=HISTORY_PAGE_SIZE,total=total,
                   sessions=[{"id":str(r["_id"]),"date":r["date"],"title":r.get("title","Workout"),"status":r["status"]} for r in docs])

@bp.get("/export")
@authenticated()
def export(uid):
    start,end,group=report_options()
    kind=request.args.get("format","csv")
    if kind not in ("csv","json"):raise ValueError("Choose CSV or JSON.")
    data=overview(uid,start,end,group)
    filename=f"fitsync-report-{start}-to-{end}.{kind}"
    if kind=="json":
        response=jsonify(data)
    else:
        buffer=StringIO(newline="")
        writer=csv.writer(buffer,lineterminator="\r\n")
        writer.writerow(["Period start","Period end","Workout sessions (completed or skipped)","Meal ideas","Personal events","Habit check-ins"])
        for p in data["periods"]:
            writer.writerow([p["start"],p["end"],*[p[k] for k in METRICS]])
        writer.writerow(["TOTAL","",*[data["counts"][k] for k in METRICS]])
        # Fixed strings, ISO dates and integer counts only: no formula injection or private content.
        response=Response(buffer.getvalue(),mimetype="text/csv")
    response.headers["Content-Disposition"]=f'attachment; filename="{filename}"'
    return response

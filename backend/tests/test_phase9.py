from datetime import date, timedelta, datetime, timezone
import csv
import io
import mongomock
import pytest
from app import create_app
from app.reports import periods

D=date.today().isoformat()
Y=(date.today()-timedelta(days=1)).isoformat()
START=(date.today()-timedelta(days=29)).isoformat()
OLD=(date.today()-timedelta(days=31)).isoformat()
R=f"?start={START}&end={D}"

@pytest.fixture
def ctx():
    app=create_app({"TESTING":True,"MONGO_CLIENT":mongomock.MongoClient(),"DEBUG_RETURN_TOKENS":True})
    c=app.test_client()
    def account(email,consents=None):
        assert c.post("/api/auth/register",json={"email":email,"password":"Test12345","age_group":"13_17"}).status_code==201
        r=c.post("/api/auth/login",json={"email":email,"password":"Test12345"}).json
        h={"Authorization":"Bearer "+r["token"]}
        if consents:assert c.put("/api/auth/me",headers=h,json={"consents":consents}).status_code==200
        return h,r["user"]["id"]
    return app,c,account

def session(db,u,day,status,title="Demo session"):
    return db.workout_sessions.insert_one({"user_id":u,"date":day,"title":title,"status":status,"summary":{"private":"never expose","duration_s":500},"exercises":[{"name":"Private exercise","weight":12}],"skip_note":"never expose","created_at":datetime.now(timezone.utc)})

def test_periods_calendar_boundaries():
    week=periods("2026-12-30","2027-01-05","week")
    assert [(p["start"],p["end"]) for p in week]==[("2026-12-30","2027-01-03"),("2027-01-04","2027-01-05")]
    month=periods("2024-02-28","2024-03-02","month")
    assert [(p["start"],p["end"]) for p in month]==[("2024-02-28","2024-02-29"),("2024-03-01","2024-03-02")]
    assert periods(D,D,"week")[0]["start"]==D

def test_empty_and_auth_validation(ctx):
    _,c,acc=ctx;h,_=acc("one@example.test")
    for endpoint in ["/api/reports","/api/reports/workouts","/api/reports/export"]:
        assert c.get(endpoint+R).status_code==401
        assert c.get(endpoint+"?start=bad&end="+D,headers=h).status_code==400
        assert c.get(endpoint+"?start="+D+"&end="+START,headers=h).status_code==400
        assert c.get(endpoint+"?start=2020-01-01&end="+D,headers=h).status_code==400
    for q in ["&group=year","&include_journals=maybe"]:
        assert c.get("/api/reports"+R+q,headers=h).status_code==400
    for q in ["&status=planned","&page=0","&page=abc","&page=10001"]:
        assert c.get("/api/reports/workouts"+R+q,headers=h).status_code==400
    assert c.get("/api/reports/export"+R+"&format=html",headers=h).status_code==400
    r=c.get("/api/reports"+R,headers=h)
    assert r.status_code==200 and r.headers["Cache-Control"]=="no-store"
    assert r.json["counts"]=={"workout_sessions":0,"meal_ideas":0,"personal_events":0,"habit_checkins":0}
    assert r.json["journal_summary"]=={}
    assert c.get("/api/reports/workouts"+R,headers=h).json["total"]==0

def test_summary_inclusive_dates_grouping_isolation_and_no_writes(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test");other,o=acc("two@example.test")
    db=app.db
    session(db,u,START,"completed");session(db,u,D,"skipped")
    session(db,u,D,"planned");session(db,u,D,"in_progress");session(db,u,OLD,"completed");session(db,o,D,"completed")
    db.workout_plans.insert_one({"user_id":u,"status":"active","template":[{"day":date.today().weekday(),"type":"strength"}]})
    for day,slot in [(START,"lunch"),(D,"dinner"),(OLD,"breakfast")]:db.meal_plans.insert_one({"user_id":u,"date":day,"slot":slot,"title":"private meal"})
    db.meal_plans.insert_one({"user_id":o,"date":D,"slot":"lunch","title":"other meal"})
    db.calendar_events.insert_one({"user_id":u,"date":D,"title":"secret event","notes":"secret note"})
    db.calendar_events.insert_one({"user_id":o,"date":D,"title":"another event"})
    db.habit_logs.insert_many([{"user_id":u,"date":Y,"habit_id":"a","status":"done"},{"user_id":u,"date":D,"habit_id":"a","status":"skipped"},{"user_id":o,"date":D,"habit_id":"b","status":"done"}])
    before={n:db[n].count_documents({}) for n in db.list_collection_names()}
    for group in ("week","month"):
        r=c.get("/api/reports"+R+"&group="+group,headers=h)
        assert r.status_code==200,r.json
        d=r.json
        assert d["counts"]=={"workout_sessions":2,"meal_ideas":2,"personal_events":1,"habit_checkins":2}
        assert d["workout_status"]=={"completed":1,"skipped":1}
        assert d["habit_choices"]=={"done":1,"skipped":1}
        for k,v in d["counts"].items():assert sum(p[k] for p in d["periods"])==v
        assert d["periods"][0]["start"]==START and d["periods"][-1]["end"]==D
        assert "secret event" not in str(d) and "private meal" not in str(d)
    assert c.get("/api/reports"+R,headers=other).json["counts"]=={"workout_sessions":1,"meal_ideas":1,"personal_events":1,"habit_checkins":1}
    assert {n:db[n].count_documents({}) for n in before}==before

def test_history_pagination_and_projection(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test");other,o=acc("two@example.test")
    for i in range(17):session(app.db,u,D,"completed",f"Demo {i}")
    session(app.db,u,Y,"skipped","Skipped demo")
    session(app.db,u,D,"planned","unrecorded")
    session(app.db,o,D,"completed","other record")
    a=c.get("/api/reports/workouts"+R,headers=h).json
    b=c.get("/api/reports/workouts"+R+"&page=2",headers=h).json
    assert a["total"]==18 and len(a["sessions"])==15 and len(b["sessions"])==3
    ids=[s["id"] for s in a["sessions"]+b["sessions"]]
    assert len(set(ids))==18
    assert b["sessions"][-1]["status"]=="skipped"
    assert set(a["sessions"][0])=={"id","date","title","status"}
    assert "other record" not in str(a) and "private" not in str(a) and "unrecorded" not in str(a)
    assert c.get("/api/reports/workouts"+R+"&status=completed",headers=h).json["total"]==17
    assert c.get("/api/reports/workouts"+R+"&status=skipped",headers=h).json["total"]==1

def test_journal_opt_in_consent_revocation_and_projection(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test");other,o=acc("two@example.test",{"wellness_tracking":True,"journal_tracking":True})
    db=app.db
    db.hydration_logs.insert_many([{"user_id":u,"date":D,"ml":900},{"user_id":u,"date":D,"ml":200},{"user_id":o,"date":Y,"ml":400}])
    db.sleep_logs.insert_one({"user_id":u,"date":D,"quality":"restful","duration_minutes":500,"notes":"private sleep note"})
    db.recovery_logs.insert_one({"user_id":u,"date":D,"energy":"okay","stress":"high","notes":"private recovery note"})
    db.mood_logs.insert_one({"user_id":u,"date":D,"mood":"calm","reflection":"secret reflection"})
    db.cycle_logs.insert_one({"user_id":u,"start_date":D,"end_date":D})
    private=R+"&include_journals=1"
    assert c.get("/api/reports"+private,headers=h).json["journal_summary"]=={}
    c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":True}})
    assert c.get("/api/reports"+R,headers=h).json["journal_summary"]=={}
    j=c.get("/api/reports"+private,headers=h).json["journal_summary"]
    assert set(j)=={"hydration","sleep","recovery"} and j["hydration"]=={"recorded_days":1}
    assert j["sleep"]=={"recorded_days":1,"category":"quality","values":{"restful":1}}
    assert j["recovery"]["values"]=={"okay":1}
    c.put("/api/auth/me",headers=h,json={"consents":{"journal_tracking":True}})
    j=c.get("/api/reports"+private,headers=h).json["journal_summary"]
    assert j["reflection"]["values"]=={"calm":1}
    assert not any(v in str(j) for v in ["private sleep note","secret reflection","duration_minutes","cycle","stress","ml"])
    assert c.get("/api/reports"+private,headers=other).json["journal_summary"]["sleep"]["recorded_days"]==0
    c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":False,"journal_tracking":False}})
    assert c.get("/api/reports"+private,headers=h).json["journal_summary"]=={}
    assert db.mood_logs.count_documents({"user_id":u})==1

def test_csv_json_export_no_private_data(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test",{"journal_tracking":True,"wellness_tracking":True})
    db=app.db
    session(db,u,D,"completed","=FORMULA()")
    db.calendar_events.insert_one({"user_id":u,"date":D,"title":"=EXTERNAL()","notes":"Secret event"})
    db.mood_logs.insert_one({"user_id":u,"date":D,"mood":"calm","reflection":"private reflection"})
    r=c.get("/api/reports/export"+R+"&format=csv&include_journals=1",headers=h)
    assert r.status_code==200 and r.mimetype=="text/csv" and r.headers["Cache-Control"]=="no-store"
    assert ".csv" in r.headers["Content-Disposition"]
    rows=list(csv.reader(io.StringIO(r.text)))
    assert rows[-1]==["TOTAL","","1","0","1","0"]
    assert len(rows[0])==6
    j=c.get("/api/reports/export"+R+"&format=json&include_journals=1",headers=h)
    assert j.status_code==200 and j.json["counts"]["workout_sessions"]==1
    assert "journal_summary" not in j.json and ".json" in j.headers["Content-Disposition"]
    for data in [r.text,j.text]:
        assert not any(v in data for v in ["private reflection","secret","Secret event","=FORMULA","=EXTERNAL","one@example.test","calm"])

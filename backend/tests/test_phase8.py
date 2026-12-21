from datetime import date, datetime, timedelta, timezone
import pytest
import mongomock
from app import create_app

D=date.today().isoformat()
Y=(date.today()-timedelta(days=1)).isoformat()
DAY=date.today().weekday()
Q=f"?start={Y}&end={D}"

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

def habit(c,h):
    r=c.post("/api/lifestyle/habits",headers=h,json={"kind":"rest","days":[DAY],"start_date":D})
    assert r.status_code==201,r.json
    return r.json["habit"]["id"]

def event(c,h,title="School, meeting; today"):
    r=c.post("/api/calendar/events",headers=h,json={"date":D,"title":title,"category":"school","start_time":"15:00","end_time":"16:00","notes":"private note"})
    assert r.status_code==201,r.json
    return r.json["event"]["id"]

def reminder(c,h):
    r=c.post("/api/reminders",headers=h,json={"template":"personal","title":"Read a book","time":"09:00","days":[DAY],"start_date":D})
    assert r.status_code==201,r.json
    return r.json["reminder"]["id"]

def test_habits(ctx):
    app,c,acc=ctx; h,u=acc("one@example.test");other,_=acc("two@example.test")
    hid=habit(c,h);path=f"/api/lifestyle/habits/{hid}"
    assert c.post("/api/lifestyle/habits",headers=h,json={"kind":"rest","days":[DAY]}).status_code==409
    assert c.post("/api/lifestyle/habits",headers=h,json={"kind":"weight_loss","days":[DAY]}).status_code==400
    assert c.put(path,headers=other,json={"paused":True}).status_code==404
    assert c.put(path+"/log/"+D,headers=h,json={"status":"done"}).status_code==200
    assert c.put(path+"/log/"+D,headers=h,json={"status":"skipped"}).status_code==200
    assert c.get("/api/lifestyle/habits"+Q,headers=h).json["logs"][0]["status"]=="skipped"
    assert c.get("/api/lifestyle/habits"+Q,headers=other).json["habits"]==[]
    assert c.delete(path+"/log/"+D,headers=h).status_code==200
    assert c.put(path,headers=h,json={"paused":True}).status_code==200
    assert c.put(path+"/log/"+D,headers=h,json={"status":"done"}).status_code==400
    assert c.delete(path,headers=h).status_code==200
    assert app.db.habit_logs.count_documents({})==0

def test_journal_consent_delete(ctx):
    app,c,acc=ctx; h,u=acc("one@example.test");other,_=acc("two@example.test",{"journal_tracking":True})
    path="/api/lifestyle/journal/"+D
    assert c.put(path,headers=h,json={"mood":"calm"}).status_code==403
    assert c.put("/api/auth/me",headers=h,json={"consents":{"journal_tracking":True}}).status_code==200
    assert c.put(path,headers=h,json={"mood":"calm","reflection":"Quiet evening"}).status_code==200
    assert c.get("/api/lifestyle/journal"+Q,headers=h).json["entries"][0]["reflection"]=="Quiet evening"
    assert c.get("/api/lifestyle/journal"+Q,headers=other).json["entries"]==[]
    assert c.put("/api/auth/me",headers=h,json={"consents":{"journal_tracking":False}}).status_code==200
    assert c.get("/api/lifestyle/journal"+Q,headers=h).status_code==403
    assert c.delete("/api/lifestyle/journal/data",headers=h).status_code==200
    assert app.db.mood_logs.count_documents({})==0

def test_events_and_export(ctx):
    _,c,acc=ctx;h,_=acc("one@example.test");other,_=acc("two@example.test")
    eid=event(c,h);path=f"/api/calendar/events/{eid}"
    assert c.delete(path,headers=other).status_code==404
    assert c.post("/api/calendar/events",headers=h,json={"date":D,"title":"Invalid","start_time":"16:00","end_time":"15:00"}).status_code==400
    e=c.get("/api/calendar"+Q,headers=h).json["entries"]
    assert e[0]["event_id"]==eid and e[0]["notes"]=="private note"
    assert c.get("/api/calendar"+Q,headers=other).json["entries"]==[]
    x=c.get("/api/calendar/export"+Q,headers=h)
    assert x.status_code==200 and x.mimetype=="text/calendar"
    assert "SUMMARY:School\\, meeting\\; today" in x.text and "private note" not in x.text
    assert c.put(path,headers=h,json={"date":D,"title":"Changed"}).status_code==200
    assert c.delete(path,headers=h).status_code==200
    assert c.get("/api/calendar"+Q,headers=h).json["entries"]==[]

def test_calendar_overlay_and_preservation(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test",{"journal_tracking":True,"wellness_tracking":True,"menstrual_tracking":True})
    habit(c,h);reminder(c,h);event(c,h)
    c.put("/api/lifestyle/journal/"+D,headers=h,json={"mood":"calm","reflection":"never export"})
    app.db.meal_plans.insert_one({"user_id":u,"date":D,"slot":"lunch","title":"Meal idea"})
    app.db.hydration_logs.insert_one({"user_id":u,"date":D})
    app.db.cycle_logs.insert_one({"user_id":u,"start_date":D,"end_date":D})
    p=app.db.workout_plans.insert_one({"user_id":u,"status":"active","template":[{"day":DAY,"type":"rest","title":"Rest day"}],"created_at":datetime.now(timezone.utc)-timedelta(days=2)}).inserted_id
    entries=c.get("/api/calendar"+Q,headers=h).json["entries"]
    assert {x["kind"] for x in entries}=={"workout","habit","reminder","meal","personal"}
    assert app.db.workout_sessions.count_documents({})==0
    r=c.get("/api/calendar"+Q+"&include_private=1&today="+D,headers=h)
    assert r.status_code==200,r.json
    private=[x for x in r.json["entries"] if x["kind"]=="private"]
    assert {x["title"] for x in private}=={"Water journal entry","Wellness journal entry","Recorded period"}
    assert "never export" not in str(r.json)
    x=c.get("/api/calendar/export"+Q+"&include_workouts=1&include_private=1",headers=h).text
    assert "Rest day" in x and "School" in x
    for s in ["Recorded period","Wellness journal","never export","Water journal","Read a book","Meal idea","Make time to rest","private note"]:assert s not in x
    app.db.workout_sessions.insert_one({"user_id":u,"plan_id":str(p),"origin_date":D,"date":Y,"title":"Moved","status":"planned"})
    workouts=[x for x in c.get("/api/calendar"+Q,headers=h).json["entries"] if x["kind"]=="workout"]
    assert len(workouts)==1 and workouts[0]["title"]=="Moved"
    c.put("/api/auth/me",headers=h,json={"consents":{"journal_tracking":False,"wellness_tracking":False,"menstrual_tracking":False}})
    assert not any(x["kind"]=="private" for x in c.get("/api/calendar"+Q+"&include_private=1",headers=h).json["entries"])

def test_reminders(ctx):
    _,c,acc=ctx;h,_=acc("one@example.test");other,_=acc("two@example.test")
    rid=reminder(c,h);path="/api/reminders/"+rid
    def due(t):return c.get("/api/reminders/due?date="+D+"&time="+t,headers=h).json["due"]
    assert not due("12:00")
    assert c.put("/api/reminders/preferences",headers=h,json={"enabled":True}).status_code==200
    assert not due("08:59") and due("09:00")[0]["id"]==rid
    assert not due("23:00") and not due("06:00")
    assert c.put("/api/reminders/preferences",headers=h,json={"quiet_start":"09:00","quiet_end":"12:00"}).status_code==200
    assert not due("10:00") and due("12:00")
    assert c.put("/api/reminders/preferences",headers=h,json={"quiet_start":"12:00"}).status_code==400
    assert c.put(path,headers=h,json={"time":"25:00"}).status_code==400
    assert c.post(path+"/dismiss",headers=other,json={"date":D}).status_code==404
    assert c.post(path+"/dismiss",headers=h,json={"date":D}).status_code==200
    assert not due("13:00")
    assert c.delete(path,headers=h).status_code==200

def test_badges_and_export(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test",{"journal_tracking":True})
    def earned():return {b["id"] for b in c.get("/api/lifestyle/achievements",headers=h).json["badges"] if b["earned"]}
    assert earned()==set()
    hid=habit(c,h);event(c,h);reminder(c,h)
    c.put("/api/lifestyle/habits/"+hid+"/log/"+D,headers=h,json={"status":"done"})
    assert earned()=={"rest","routine","calendar"}
    c.delete("/api/lifestyle/habits/"+hid,headers=h)
    assert earned()=={"calendar"}
    c.put("/api/reminders/preferences",headers=h,json={"enabled":True})
    c.put("/api/lifestyle/journal/"+D,headers=h,json={"mood":"calm"})
    x=c.get("/api/auth/me/export",headers=h)
    assert x.status_code==200
    for col in ["calendar_events","notifications","reminder_preferences","mood_logs"]:assert col in str(x.json)
    assert c.delete("/api/auth/me",headers=h,json={"password":"Test12345"}).status_code==200
    for col in ["calendar_events","notifications","reminder_preferences","mood_logs"]:assert app.db[col].count_documents({"user_id":u})==0

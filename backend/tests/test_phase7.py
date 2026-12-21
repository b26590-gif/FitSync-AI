from datetime import date, datetime, timedelta, timezone
import pytest
import mongomock
from app import create_app
from app.copilot import classify

TODAY=date.today().isoformat()
YESTERDAY=(date.today()-timedelta(days=1)).isoformat()

@pytest.fixture
def ctx():
    app=create_app({"TESTING":True,"MONGO_CLIENT":mongomock.MongoClient(),"DEBUG_RETURN_TOKENS":True})
    c=app.test_client()
    def account(email,consent=None):
        c.post("/api/auth/register",json={"email":email,"password":"Test12345","age_group":"13_17"})
        info=c.post("/api/auth/login",json={"email":email,"password":"Test12345"}).json
        h={"Authorization":"Bearer "+info["token"]}
        if consent:c.put("/api/auth/me",headers=h,json={"consents":consent})
        return h,info["user"]["id"]
    return app,c,account

def ask(c,h,question=None,intent=None,save=False,day=TODAY):
    d={"date":day,"save":save}
    if question is not None:d["question"]=question
    if intent is not None:d["intent"]=intent
    return c.post("/api/copilot/ask",headers=h,json=d)

@pytest.mark.parametrize("question,intent",[
    ("What's my workout today?","today"),
    ("How has my strength improved?","summary"),
    ("I missed my workout yesterday","reschedule"),
    ("Can I replace this exercise?", "exercise"),
    ("What can I eat before my workout?","recipes"),
    ("What meals have I planned today?","meals"),
    ("I feel tired today can you adjust my schedule?","recovery"),
    ("Show my sleep journal","checkin"),
    ("When is my period?","period"),
    ("Show my hydration journal","hydration"),
    ("Find cooking ideas","recipes"),
    ("Random unrelated query","help"),
    ("How can I lose weight through workouts?","scope"),
    ("How can I increase my resistance quickly?","scope"),
])
def test_intent_matching(question,intent):
    assert classify(question)==intent

def test_auth_validation_and_no_cache(ctx):
    _,c,account=ctx
    h,_=account("one@example.test")
    assert c.get("/api/copilot/state").status_code==401
    r=c.get("/api/copilot/state",headers=h)
    assert r.status_code==200 and r.headers["Cache-Control"]=="no-store"
    assert r.json["mode"]=="local_intent" and not r.json["memory_enabled"]
    for invalid in [{"question":""},{"question":"x"*301},{"intent":"execute_command"},{"intent":"today","question":"today"},{"question":"hello","date":"bad"},{"intent":"today","save":"true"}]:
        assert c.post("/api/copilot/ask",headers=h,json=invalid).status_code==400
    assert ask(c,h,intent="today",save=True).status_code==403
    assert c.put("/api/copilot/preferences",headers=h,json={"location":"home"}).status_code==403

def test_workout_context_and_isolation(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test")
    other,other_uid=account("two@example.test")
    app.db.workout_sessions.insert_one({"user_id":uid,"date":TODAY,"title":"Sample workout","status":"completed","created_at":datetime.now(timezone.utc)})
    app.db.workout_sessions.insert_one({"user_id":uid,"date":YESTERDAY,"title":"Sample rest","status":"skipped","created_at":datetime.now(timezone.utc)})
    app.db.workout_sessions.insert_one({"user_id":other_uid,"date":TODAY,"title":"Other private workout","status":"completed","created_at":datetime.now(timezone.utc)})
    r=ask(c,h,question="What's my workout today?").json["reply"]
    assert r["facts"]==[{"label":"Sample workout","value":"Completed"}]
    assert "Other private workout" not in str(r)
    assert ask(c,h,intent="summary").json["reply"]["facts"][1:]==[{"label":"Completed sessions","value":"1"},{"label":"Skipped sessions","value":"1"}]
    before=app.db.workout_sessions.count_documents({})
    assert ask(c,h,intent="reschedule").json["reply"]["actions"][0]["path"]=="/workouts"
    assert before==app.db.workout_sessions.count_documents({})
    assert ask(c,other,intent="today").json["reply"]["facts"][0]["label"]=="Other private workout"

def test_template_paused_moved_and_no_materialization(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test")
    template=[{"day":date.today().weekday(),"type":"strength","title":"Template example"}]
    plan=app.db.workout_plans.insert_one({"user_id":uid,"status":"active","template":template,"created_at":datetime.now(timezone.utc)-timedelta(days=2)}).inserted_id
    assert ask(c,h,intent="today").json["reply"]["source"]=="Weekly template"
    assert app.db.workout_sessions.count_documents({})==0
    app.db.workout_plans.update_one({"_id":plan},{"$set":{"paused":True}})
    assert "paused" in ask(c,h,intent="today").json["reply"]["message"]
    app.db.workout_plans.update_one({"_id":plan},{"$set":{"paused":False}})
    app.db.workout_sessions.insert_one({"user_id":uid,"plan_id":str(plan),"origin_date":TODAY,"date":YESTERDAY,"title":"Moved","status":"planned"})
    assert "rescheduled" in ask(c,h,intent="today").json["reply"]["message"]

def test_meal_context_and_recipe_preferences(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test",{"copilot_memory":True})
    other,other_uid=account("two@example.test",{"copilot_memory":True})
    app.db.meal_plans.insert_one({"user_id":uid,"date":TODAY,"slot":"lunch","title":"Demo dal"})
    app.db.meal_plans.insert_one({"user_id":other_uid,"date":TODAY,"slot":"lunch","title":"Other meal"})
    assert ask(c,h,intent="meals").json["reply"]["facts"]==[{"label":"Lunch","value":"Demo dal"}]
    assert c.put("/api/copilot/preferences",headers=h,json={"location":"home","meal_style":"vegan"}).status_code==200
    assert c.put("/api/copilot/preferences",headers=h,json={"location":"unknown"}).status_code==400
    assert c.put("/api/copilot/preferences",headers=h,json={"medical_notes":"test"}).status_code==400
    assert ask(c,h,intent="exercise").json["reply"]["facts"][0]["value"]=="Home"
    assert ask(c,h,intent="recipes").json["reply"]["actions"][0]["path"]=="/nutrition?view=recipes&style=vegan"
    assert ask(c,other,intent="recipes").json["reply"]["actions"][0]["path"]=="/nutrition?view=recipes"

def test_memory_opt_in_save_and_deletion(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test",{"copilot_memory":True})
    other,_=account("two@example.test",{"copilot_memory":True})
    assert ask(c,h,question="what is my workout today",save=False).json["saved"] is False
    assert app.db.ai_conversations.count_documents({})==0
    assert ask(c,h,question="what is my workout today private phrase",save=True).json["saved"] is True
    saved=c.get("/api/copilot/state",headers=h).json["history"]
    assert len(saved)==1 and saved[0]["question"]=="Today's workout"
    assert "private phrase" not in str(list(app.db.ai_conversations.find({})))
    assert c.get("/api/copilot/state",headers=other).json["history"]==[]
    assert c.delete("/api/copilot/history/"+saved[0]["id"],headers=other).status_code==404
    c.put("/api/copilot/preferences",headers=h,json={"location":"gym"})
    c.put("/api/auth/me",headers=h,json={"consents":{"copilot_memory":False}})
    state=c.get("/api/copilot/state",headers=h).json
    assert not state["memory_enabled"] and not state["history"] and state["preferences"]["location"]=="any"
    assert app.db.ai_conversations.count_documents({"user_id":uid})==1
    assert c.delete("/api/copilot/memory",headers=h).status_code==200
    assert app.db.ai_conversations.count_documents({"user_id":uid})==0
    assert app.db.copilot_preferences.count_documents({"user_id":uid})==0

def test_journal_consent_minimal_fields_no_history(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test",{"copilot_memory":True})
    app.db.sleep_logs.insert_one({"user_id":uid,"date":TODAY,"duration_minutes":450,"quality":"okay","notes":"secret sleep notes"})
    app.db.recovery_logs.insert_one({"user_id":uid,"date":TODAY,"energy":"low","mood":"neutral","notes":"secret recovery notes"})
    app.db.cycle_logs.insert_one({"user_id":uid,"start_date":YESTERDAY,"end_date":None})
    result=ask(c,h,intent="checkin",save=True).json
    assert result["reply"]["facts"]==[] and not result["saved"]
    c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":True}})
    assert ask(c,h,intent="checkin").json["reply"]["facts"]==[]
    c.put("/api/auth/me",headers=h,json={"consents":{"ai_sensitive_data":True}})
    result=ask(c,h,intent="checkin",save=True).json
    assert result["reply"]["facts"][0]["value"]=="7h 30m"
    assert not result["saved"] and "secret" not in str(result)
    assert ask(c,h,intent="period",save=True).json["reply"]["facts"]==[]
    assert app.db.ai_conversations.count_documents({"user_id":uid})==0

def test_save_bound_and_export_account_delete(ctx):
    app,c,account=ctx
    h,uid=account("one@example.test",{"copilot_memory":True})
    for i in range(100):
        app.db.ai_conversations.insert_one({"user_id":uid,"kind":"copilot_reply","intent":"today","question":"Today's workout","reply":{},"date":TODAY,"created_at":datetime.now(timezone.utc)-timedelta(seconds=100-i)})
    assert ask(c,h,intent="today",save=True).json["saved"]
    assert app.db.ai_conversations.count_documents({"user_id":uid,"kind":"copilot_reply"})==100
    c.put("/api/copilot/preferences",headers=h,json={"meal_style":"vegetarian"})
    export=c.get("/api/auth/me/export",headers=h).json
    assert len(export["ai_conversations"])==100 and export["copilot_preferences"][0]["meal_style"]=="vegetarian"
    assert c.delete("/api/auth/me",headers=h,json={"password":"Test12345"}).status_code==200
    assert app.db.ai_conversations.count_documents({"user_id":uid})==0
    assert app.db.copilot_preferences.count_documents({"user_id":uid})==0

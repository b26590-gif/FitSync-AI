from datetime import date, timedelta
import mongomock
import pytest
from app import create_app

TODAY = date.today().isoformat()
YESTERDAY = (date.today() - timedelta(days=1)).isoformat()
TOMORROW = (date.today() + timedelta(days=2)).isoformat()

@pytest.fixture
def ctx():
    app = create_app({"TESTING": True, "MONGO_CLIENT": mongomock.MongoClient(), "DEBUG_RETURN_TOKENS": True})
    c = app.test_client()
    def account(email, consent=False):
        r = c.post("/api/auth/register", json={"email":email, "password":"Test12345", "age_group":"13_17"})
        assert r.status_code == 201
        info = c.post("/api/auth/login", json={"email":email,"password":"Test12345"}).json
        h = {"Authorization":"Bearer "+info["token"]}
        if consent:
            c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":True}})
        return h, info["user"]["id"]
    return app,c,account

def get_plan(c,h):
    return c.get(f"/api/nutrition/plan?start={YESTERDAY}&end={TOMORROW}",headers=h)

def test_recipes_authenticated_and_favorites(ctx):
    _, c, account = ctx
    h,_=account("a@example.test")
    other,_=account("b@example.test")
    assert c.get("/api/nutrition/recipes").status_code==401
    r=c.get("/api/nutrition/recipes",headers=h)
    assert len(r.json["recipes"])>=10
    assert r.headers["Cache-Control"]=="no-store"
    assert all("calories" not in r and "macros" not in r for r in r.json["recipes"])
    assert c.put("/api/nutrition/recipes/dal-rice/favorite",headers=h).status_code==200
    assert c.get("/api/nutrition/recipes",headers=h).json["favorites"]==["dal-rice"]
    assert c.get("/api/nutrition/recipes",headers=other).json["favorites"]==[]
    assert c.delete("/api/nutrition/recipes/dal-rice/favorite",headers=h).status_code==200
    assert c.put("/api/nutrition/recipes/nonexistent/favorite",headers=h).status_code==404

def test_plan_update_grocery_isolation(ctx):
    app,c,account=ctx
    h,uid=account("a@example.test")
    other,_=account("b@example.test")
    url=f"/api/nutrition/plan/{TODAY}/lunch"
    r=c.put(url,headers=h,json={"recipe_id":"dal-rice"})
    assert r.status_code==200
    assert r.json["meal"]["title"]=="Dal, rice and cucumber salad"
    c.put(f"/api/nutrition/plan/{TODAY}/dinner",headers=h,json={"recipe_id":"veg-khichdi"})
    result=get_plan(c,h).json
    assert len(result["meals"])==2 and result["grocery"].count("Rice")==1
    assert get_plan(c,other).json=={"meals":[],"grocery":[]}
    assert c.put(url,headers=h,json={"title":"Sample homemade meal","ingredients":["Roti","Tomato"],"recipe_id":None}).status_code==200
    assert app.db.meal_plans.count_documents({"user_id":uid})==2
    assert "Roti" in get_plan(c,h).json["grocery"]
    assert c.delete(url,headers=other).status_code==200
    assert len(get_plan(c,h).json["meals"])==2
    assert c.delete(url,headers=h).status_code==200
    assert len(get_plan(c,h).json["meals"])==1

def test_plan_input_validation_and_clear(ctx):
    _,c,account=ctx
    h,_=account("a@example.test")
    url=f"/api/nutrition/plan/{TODAY}/lunch"
    for payload in [{"recipe_id":"bad"},{"recipe_id":"idli-sambar"},{"recipe_id":[]},{"title":""},{"title":"X","ingredients":[{}]},{"title":"X","ingredients":"rice"}]:
        assert c.put(url,headers=h,json=payload).status_code==400
    assert c.put("/api/nutrition/plan/invalid/lunch",headers=h,json={"title":"X"}).status_code==400
    assert c.put(f"/api/nutrition/plan/{TODAY}/invalid",headers=h,json={"title":"X"}).status_code==400
    assert c.get("/api/nutrition/plan?start=2000-01-01&end=2026-12-31",headers=h).status_code==400
    c.put(f"/api/nutrition/plan/{TOMORROW}/lunch",headers=h,json={"recipe_id":"dal-rice"})
    c.put("/api/nutrition/recipes/dal-rice/favorite",headers=h)
    assert c.delete("/api/nutrition/data",headers=h).status_code==200
    assert get_plan(c,h).json["meals"]==[]
    assert c.get("/api/nutrition/recipes",headers=h).json["favorites"]==[]

def test_journal_consent_and_hydration(ctx):
    app,c,account=ctx
    h,uid=account("a@example.test")
    other,_=account("b@example.test",True)
    data={"date":TODAY,"time":"10:00","kind":"glass","ml":None}
    assert c.get("/api/wellness/hydration").status_code==401
    assert c.get("/api/wellness/hydration",headers=h).status_code==403
    assert c.post("/api/wellness/hydration",headers=h,json=data).status_code==403
    assert c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":"yes"}}).status_code==400
    assert c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":True}}).status_code==200
    r=c.post("/api/wellness/hydration",headers=h,json=data)
    assert r.status_code==201
    item=r.json["entry"]
    assert item["ml"] is None
    assert c.get("/api/wellness/hydration",headers=h).headers["Cache-Control"]=="no-store"
    assert c.get("/api/wellness/hydration",headers=other).json["entries"]==[]
    assert c.delete("/api/wellness/hydration/"+item["id"],headers=other).status_code==404
    assert c.delete("/api/wellness/hydration/"+item["id"],headers=h).status_code==200
    assert app.db.hydration_logs.count_documents({"user_id":uid})==0

def test_hydration_validation(ctx):
    _,c,account=ctx
    h,_=account("a@example.test",True)
    base={"date":TODAY,"time":"09:20","kind":"bottle","ml":250}
    for bad in [{"date":"bad"},{"date":TOMORROW},{"time":"25:00"},{"kind":"invalid"},{"ml":True},{"ml":-20},{"ml":"100"},{"ml":2001}]:
        assert c.post("/api/wellness/hydration",headers=h,json={**base,**bad}).status_code==400
    assert c.post("/api/wellness/hydration",headers=h,json=base).status_code==201

def test_sleep_overnight_and_update(ctx):
    app,c,account=ctx
    h,uid=account("a@example.test",True)
    other,_=account("b@example.test",True)
    url=f"/api/wellness/sleep/{TODAY}"
    r=c.put(url,headers=h,json={"bedtime":"22:30","wake_time":"06:30","quality":"restful","notes":"Fictional entry"})
    assert r.status_code==200 and r.json["entry"]["duration_minutes"]==480
    assert c.get("/api/wellness/sleep",headers=other).json["sleep"]==[]
    r=c.put(url,headers=h,json={"bedtime":"13:00","wake_time":"14:15","quality":"okay"})
    assert r.json["entry"]["duration_minutes"]==75
    assert app.db.sleep_logs.count_documents({"user_id":uid})==1
    assert c.put(url,headers=h,json={"bedtime":"", "wake_time":"", "quality":"restless"}).json["entry"]["duration_minutes"] is None
    for bad in [{"bedtime":"22:00"},{"bedtime":"23:60","wake_time":"06:00"},{"bedtime":"12:00","wake_time":"12:00"},{"quality":"perfect"},{"notes":"x"*501}]:
        assert c.put(url,headers=h,json=bad).status_code==400
    assert c.delete(url,headers=other).status_code==200
    assert len(c.get("/api/wellness/sleep",headers=h).json["sleep"])==1

def test_recovery_opt_out_clear_export(ctx):
    app,c,account=ctx
    h,uid=account("a@example.test",True)
    url=f"/api/wellness/recovery/{TODAY}"
    assert c.put(url,headers=h,json={"energy":"low","soreness":"mild","stress":"some","mood":"mixed","notes":"Demo"}).status_code==200
    assert c.put(url,headers=h,json={"energy":"okay"}).status_code==200
    assert c.put(url,headers=h,json={"soreness":{}}).status_code==400
    assert app.db.recovery_logs.count_documents({"user_id":uid})==1
    assert c.get("/api/wellness/sleep",headers=h).json["recovery"][0]["energy"]=="okay"
    assert c.get("/api/auth/me/export",headers=h).json["recovery_logs"]
    c.put("/api/auth/me",headers=h,json={"consents":{"wellness_tracking":False}})
    assert c.get("/api/wellness/sleep",headers=h).status_code==403
    assert c.delete("/api/wellness/data/recovery",headers=h).status_code==200
    assert app.db.recovery_logs.count_documents({"user_id":uid})==0

def test_account_delete_cleans_phase6_collections(ctx):
    app,c,account=ctx
    h,uid=account("a@example.test",True)
    for name in ("meal_plans","recipe_favorites","hydration_logs","sleep_logs","recovery_logs"):
        payload={"user_id":uid,"date":TODAY}
        if name=="meal_plans":payload["slot"]="lunch"
        if name=="recipe_favorites":payload["recipe_id"]="dal-rice"
        app.db[name].insert_one(payload)
    assert c.delete("/api/auth/me",headers=h,json={"password":"Test12345"}).status_code==200
    assert all(app.db[name].count_documents({"user_id":uid})==0 for name in ("meal_plans","recipe_favorites","hydration_logs","sleep_logs","recovery_logs"))

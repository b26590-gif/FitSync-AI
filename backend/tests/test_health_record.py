from datetime import date, timedelta
import pytest
import mongomock
from app import create_app

D=date.today().isoformat()
Y=(date.today()-timedelta(days=1)).isoformat()
URL="/api/health-record"
# Fictional values for validation only; not examples or recommendations for users.
PAYLOAD={"date":D,"measurement":"123.45","unit":"kg","from_health_visit":True}

@pytest.fixture
def ctx():
    app=create_app({"TESTING":True,"MONGO_CLIENT":mongomock.MongoClient(),"DEBUG_RETURN_TOKENS":True})
    c=app.test_client()
    def account(email,enable=False):
        assert c.post("/api/auth/register",json={"email":email,"password":"Test12345","age_group":"13_17"}).status_code==201
        r=c.post("/api/auth/login",json={"email":email,"password":"Test12345"}).json
        h={"Authorization":"Bearer "+r["token"]}
        assert r["user"]["consents"]["health_record_tracking"] is False
        if enable:
            assert c.put("/api/auth/me",headers=h,json={"consents":{"health_record_tracking":True}}).status_code==200
        return h,r["user"]["id"]
    return app,c,account

def test_auth_and_opt_in(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test")
    assert c.get(URL).status_code==401
    assert c.put(URL,json=PAYLOAD).status_code==401
    assert c.delete(URL).status_code==401
    assert c.get(URL,headers=h).status_code==403
    assert c.put(URL,headers=h,json=PAYLOAD).status_code==403
    assert c.put("/api/auth/me",headers=h,json={"consents":{"health_record_tracking":"true"}}).status_code==400
    assert c.put("/api/auth/me",headers=h,json={"consents":{"health_record_tracking":True}}).status_code==200
    r=c.get(URL,headers=h)
    assert r.status_code==200 and r.json=={"record":None} and r.headers["Cache-Control"]=="no-store"
    assert app.db.health_records.count_documents({})==0

def test_one_record_replacement_and_isolation(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test",True);other,o=acc("two@example.test",True)
    r=c.put(URL,headers=h,json=PAYLOAD)
    assert r.status_code==200 and r.headers["Cache-Control"]=="no-store"
    assert r.json["record"]=={"date":D,"measurement":"123.45","unit":"kg","source":"health_visit"}
    assert c.get(URL,headers=other).json=={"record":None}
    replacement={**PAYLOAD,"measurement":"124.56","unit":"lb","date":Y}
    assert c.put(URL,headers=h,json=replacement).status_code==200
    assert app.db.health_records.count_documents({"user_id":u})==1
    assert app.db.health_records.find_one({"user_id":u})["measurement"]=="124.56"
    assert c.delete(URL,headers=other).status_code==200
    assert c.get(URL,headers=h).json["record"]["measurement"]=="124.56"

def test_validation(ctx):
    _,c,acc=ctx;h,_=acc("one@example.test",True)
    for extra in [
        {"measurement":"0"},{"measurement":"-1"},{"measurement":"NaN"},{"measurement":False},{"measurement":"1e2"},
        {"measurement":"123.456"},{"date":"not a date"},{"date":"2099-01-01"},{"unit":"bad"},
        {"from_health_visit":False},{"from_health_visit":"true"},{"target":"123"},{"user_id":"other"},{"notes":"private"}
    ]:
        assert c.put(URL,headers=h,json={**PAYLOAD,**extra}).status_code==400,extra
    assert c.get(URL,headers=h).json=={"record":None}

def test_no_report_disclosure_and_deletion(ctx):
    app,c,acc=ctx;h,u=acc("one@example.test",True)
    assert c.put(URL,headers=h,json=PAYLOAD).status_code==200
    r=c.get("/api/reports?start="+Y+"&end="+D+"&include_journals=1",headers=h)
    assert r.status_code==200 and "health_record" not in str(r.json) and PAYLOAD["measurement"] not in str(r.json)
    r=c.get("/api/reports/export?start="+Y+"&end="+D+"&format=json",headers=h)
    assert r.status_code==200 and PAYLOAD["measurement"] not in r.text
    r=c.get("/api/calendar?start="+Y+"&end="+D+"&include_private=1",headers=h)
    assert r.status_code==200 and PAYLOAD["measurement"] not in r.text
    r=c.get("/api/auth/me/export",headers=h)
    assert r.status_code==200 and len(r.json["health_records"])==1
    assert c.put("/api/auth/me",headers=h,json={"consents":{"health_record_tracking":False}}).status_code==200
    assert c.get(URL,headers=h).status_code==403
    assert c.delete(URL,headers=h).status_code==200
    assert app.db.health_records.count_documents({"user_id":u})==0
    assert c.put("/api/auth/me",headers=h,json={"consents":{"health_record_tracking":True}}).status_code==200
    assert c.put(URL,headers=h,json=PAYLOAD).status_code==200
    assert c.delete("/api/auth/me",headers=h,json={"password":"Test12345"}).status_code==200
    assert app.db.health_records.count_documents({"user_id":u})==0

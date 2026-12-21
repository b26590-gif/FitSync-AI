"""Local intent-based copilot with bounded, read-only answers and explicit memory.
No external model calls; no unsupervised workout mutations or medical recommendations.
"""
import re
import math
from collections import Counter
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from flask import Blueprint, current_app, jsonify
from .auth import current_user, now
from .wellness_common import authenticated, body, parse_date, choice

bp = Blueprint("copilot", __name__)
MAX_HISTORY = 100
PREFERENCES = {"location": {"any", "home", "gym", "both"},
               "meal_style": {"any", "vegetarian", "vegan", "eggetarian", "non_vegetarian"}}
DEFAULT_PREFS = {key: "any" for key in PREFERENCES}
LABELS = {"today": "Today's workout", "summary": "Recent workout summary", "reschedule": "Adjust my schedule",
          "exercise": "Exercise library", "meals": "Today's meal plan", "recipes": "Browse recipes",
          "recovery": "Rest and recovery", "checkin": "Recorded wellness check-in",
          "hydration": "Hydration journal", "period": "Period tracker", "memory": "Copilot preferences",
          "help": "Copilot help", "scope": "Copilot scope"}
# Ordered local routing, so a safety or care request cannot fall through to exercise actions.
PATTERNS = [
    ("scope", r"\b(?:los[es] weight|weight loss|fat loss|lose fat|burn fat|slim|skinny|calorie|calories|fasting|starv\w*|diet pill|weigh myself|body weight|bodyweight target|bmi|six pack|shred|cutting|bulk\w*|overtrain\w*|max out|one rep max|increase (?:my )?(?:weight|reps|sets|resistance)|target weight|lose \d+ ?(?:kg|pounds)|lift heavier|heavier weights|weight should i lift|how much (?:weight|water)|water target|drink more than|diagnos\w*|medic\w*|supplement\w*|steroid\w*|hurt myself|self harm|suicid\w*|hide (?:my|from)|conceal|alcohol|vape|gambling)\b"),
    ("recovery", r"\b(?:tired|exhausted|sore|soreness|pain|injur\w*|unwell|illness|dizzy|dizziness|faint\w*|fatigue|rest day|low energy|need rest|not feeling well)\b"),
    ("period", r"\b(?:period|menstrual|menstruation|cycle|cramps)\b"),
    ("checkin", r"\b(?:my (?:sleep|recovery|wellness) (?:log|record|journal|check in|check-in|history|entry)|how did i sleep|show (?:my )?(?:sleep|recovery) (?:log|record|check in|check-in)|recorded wellness check-in|sleep summary|sleep history)\b"),
    ("hydration", r"\b(?:hydration|water|drinks)\b"),
    ("reschedule", r"\b(?:reschedule|postpone|skip|missed|move my workout|adjust my schedule|change my schedule|adjust my workout|change workout day)\b"),
    ("summary", r"\b(?:summary|progress|history|this week|last week|past week|improved|improvement|recent workouts|logged workouts|what did i do)\b"),
    ("meals", r"\b(?:meal plan|meal today|planned meal|meals? (?:have|did) i plan\w*|my meals|my food plan|breakfast today|lunch today|dinner today|meals today|today.s meals|what is planned for (?:breakfast|lunch|dinner))\b"),
    ("recipes", r"\b(?:recipe\w*|meal ideas|food|eat|nutrition|breakfast|lunch|dinner|snack)\b"),
    ("exercise", r"\b(?:exercise library|exercise\w* (?:at home|for home)|home workouts|home exercise|at home|alternate exercise|alternative|replace|swap|equipment|exercise options|workout at home)\b"),
    ("recovery", r"\b(?:sleep|recovery|rest|relax)\b"),
    ("memory", r"\b(?:memory|remember|preferences|what do you know|forget)\b"),
    ("today", r"\b(?:workout|training|gym|schedule|session|exercise)\b"),
]

# A small local example bank for language variations not caught by explicit routes.
# Similarity selects only an existing, bounded intent; it never generates an answer.
EXAMPLES = {
    "today": ["what is scheduled for this date", "what is on my agenda today", "show my planned session"],
    "summary": ["review recent activity", "give me my weekly activity recap", "what have i logged lately"],
    "reschedule": ["modify session date", "i am unavailable on that day", "change the date of my appointment"],
    "exercise": ["find movement options", "browse activities for home", "choose another movement"],
    "meals": ["show planned menu", "what is on the menu today", "what did i put on my menu"],
    "recipes": ["find cooking ideas", "browse dishes", "show cooking options"],
    "recovery": ["take a break", "i need a break today", "i need time off"],
    "checkin": ["review recorded sleep quality", "show logged rest information"],
    "memory": ["what information have you saved", "show saved choices"],
}
STOPWORDS = {"a","an","the","i","my","me","can","you","please","for","to","of","on","is","it","what","how","have","did","do","this"}
def tokens(text):
    return [t for t in re.findall(r"[a-z]+",text.casefold()) if t not in STOPWORDS]

def similarity_intent(question):
    # TF-IDF cosine similarity against fixed example utterances. Require at least
    # two shared tokens and a meaningful margin; otherwise return the help menu.
    terms=set(tokens(question))
    examples=[(intent,Counter(tokens(sentence))) for intent, sentences in EXAMPLES.items() for sentence in sentences]
    if len(terms)<2:
        return "help"
    df=Counter(t for _, doc in examples for t in doc)
    weight=lambda term: math.log((len(examples)+1)/(df[term]+1))+1
    q={t:weight(t) for t in terms}
    qnorm=math.sqrt(sum(v*v for v in q.values()))
    scores={}
    for intent,doc in examples:
        shared=terms.intersection(doc)
        if len(shared)<2:
            continue
        vec={t:n*weight(t) for t,n in doc.items()}
        norm=math.sqrt(sum(v*v for v in vec.values()))
        score=sum(q[t]*vec[t] for t in shared)/(qnorm*norm)
        scores[intent]=max(score,scores.get(intent,0))
    best=sorted(scores.items(),key=lambda item:item[1],reverse=True)
    if best and best[0][1]>=0.55 and (len(best)==1 or best[0][1]-best[1][1]>=0.08):
        return best[0][0]
    return "help"

def classify(question):
    normalized = re.sub(r"[^\w\s'-]", " ", question.casefold())
    normalized = re.sub(r"\s+", " ", normalized).strip()
    for intent, pattern in PATTERNS:
        if re.search(pattern, normalized):
            return intent
    return similarity_intent(normalized)

def action(path, label):
    return {"path": path, "label": label}

def fact(label, value):
    return {"label": str(label), "value": str(value)}

def response(intent, message, source=None, facts=None, actions=None, savable=True):
    return {"intent": intent, "title": LABELS[intent], "message": message, "source": source,
            "facts": facts or [], "actions": actions or [], "savable": savable}

def preferences(uid, enabled):
    if not enabled:
        return DEFAULT_PREFS.copy()
    doc = current_app.db.copilot_preferences.find_one({"user_id": uid}) or {}
    return {key: doc.get(key) if isinstance(doc.get(key), str) and doc[key] in options else "any"
            for key, options in PREFERENCES.items()}

def human(value):
    return str(value).replace("_"," ").capitalize()

def records_for_today(uid, selected):
    db = current_app.db
    day = selected.isoformat()
    active = db.workout_plans.find_one({"user_id": uid, "status": "active"})
    records = list(db.workout_sessions.find({"user_id": uid, "date": day}).sort("created_at",1).limit(20))
    facts = [fact(r.get("title", "Workout"), human(r.get("status","planned"))) for r in records]
    if records:
        note = "These are the sessions recorded in your schedule. Choose whether you want to continue, rest or reschedule."
        if active and active.get("paused"):
            note = "Your active plan is paused. These are existing records for today; no new workout is being prescribed."
        return response("today", note, "Workout sessions", facts, [action("/workouts","Open My Workouts")])
    if not active:
        return response("today","No active workout plan was found. You can review your profile or workout history.","Workout plan",actions=[action("/settings","Open Settings"),action("/workouts","Open My Workouts")])
    if active.get("paused"):
        return response("today","Your workout plan is paused. You can keep it paused or review it when you are ready.","Workout plan",actions=[action("/workouts","Review schedule")])
    # Do not create sessions or present a moved session as if it were still scheduled.
    if db.workout_sessions.find_one({"user_id": uid,"plan_id":str(active["_id"]),"origin_date":day,"date":{"$ne":day}}):
        return response("today","A session originally planned for this date has been rescheduled. Check My Workouts for its updated date.","Workout sessions",actions=[action("/workouts","Review schedule")])
    created = active.get("created_at")
    if isinstance(created, datetime) and selected < created.date():
        return response("today","There is no recorded workout on this date. It is before the current plan was created.","Workout plan",actions=[action("/progress","Open workout history")])
    entry = next((t for t in active.get("template",[]) if t.get("day")==selected.weekday()),None)
    if not entry:
        return response("today","No template entry was found for this date.","Workout plan",actions=[action("/workouts","Review schedule")])
    if entry.get("type")=="rest":
        return response("today","Your saved weekly plan lists a rest day. There is no need to add a workout.","Weekly template",[fact("Plan entry","Rest day")],[action("/workouts","Open schedule")])
    return response("today","Your weekly plan has the following template entry. Open My Workouts to see the current session; the copilot has not created or changed it.",
                    "Weekly template",[fact("Template",entry.get("title","Workout"))],[action("/workouts","Open My Workouts")])

def build_response(uid, intent, selected, consents):
    db = current_app.db
    day=selected.isoformat()
    prefs=preferences(uid, bool(consents.get("copilot_memory")))
    if intent=="today":
        return records_for_today(uid,selected)
    if intent=="summary":
        start=(selected-timedelta(days=6)).isoformat()
        records=db.workout_sessions.find({"user_id":uid,"date":{"$gte":start,"$lte":day},"status":{"$in":["completed","skipped"]}})
        completed=skipped=0
        for rec in records:
            if rec.get("status")=="completed": completed += 1
            elif rec.get("status")=="skipped": skipped += 1
        return response(intent,"Here is a factual summary of the last seven calendar days. It is not a goal or performance score; rest is a valid choice.",
                        "Workout sessions",[fact("Date range",f"{start} to {day}"),fact("Completed sessions",completed),fact("Skipped sessions",skipped)],[action("/progress","View My Progress")])
    if intent=="reschedule":
        return response(intent,"You can leave a workout as it is, skip it, pause the plan or choose another day. Open your workout list to make the change yourself. I have not modified anything.",
                        "Workout scheduler",actions=[action("/workouts","Review or reschedule workouts")])
    if intent=="exercise":
        facts=[] if prefs["location"]=="any" else [fact("Saved location preference",human(prefs["location"]))]
        return response(intent,"Explore the exercise library using its equipment and location filters. Choose a comfortable activity and get qualified guidance when learning a new movement.",
                        "Exercise library",facts,[action("/library","Browse exercises"),action("/workouts","Review planned exercises")])
    if intent=="meals":
        order={"breakfast":0,"lunch":1,"dinner":2,"snack":3}
        rows=sorted(db.meal_plans.find({"user_id":uid,"date":day}),key=lambda r:order.get(r.get("slot"),4))
        facts=[fact(human(r.get("slot","meal")),r.get("title","Meal idea")) for r in rows]
        message="These are meal ideas you chose to save. They are flexible and do not limit what you can eat." if facts else "You have not saved meal ideas for this date. The planner is optional; you can add or change ideas whenever you like."
        return response(intent,message,"Meal planner",facts,[action("/nutrition","Open meal planner")])
    if intent=="recipes":
        style=prefs["meal_style"]
        facts=[] if style=="any" else [fact("Saved recipe preference",human(style))]
        path="/nutrition?view=recipes"+("" if style=="any" else "&style="+style)
        return response(intent,"Browse general recipes and choose foods you enjoy. Check ingredients for any allergies or food preferences. The copilot does not prescribe calorie, portion or dietary targets.",
                        "Recipe catalog",facts,[action(path,"Browse recipe ideas")])
    if intent=="recovery":
        return response(intent,"If you do not feel up to a planned workout, resting or rescheduling is fine. If you feel unwell or have pain, talk to a trusted adult or qualified healthcare professional. The copilot will not change your training automatically.",
                        None,actions=[action("/sleep","Open Sleep & Recovery"),action("/workouts","Review schedule")],savable=False)
    if intent=="checkin":
        if not (consents.get("ai_sensitive_data") and consents.get("wellness_tracking")):
            return response(intent,"Private wellness entries are not available to the copilot unless both wellness journaling and explicit copilot access are enabled. You may choose to view your journal directly instead.",None,actions=[action("/sleep","Open Sleep & Recovery"),action("/settings","Review consent")],savable=False)
        s=db.sleep_logs.find_one({"user_id":uid,"date":day})
        r=db.recovery_logs.find_one({"user_id":uid,"date":day})
        facts=[]
        if s:
            if isinstance(s.get("duration_minutes"),int) and s["duration_minutes"]>=0:
                mins=s["duration_minutes"]
                facts.append(fact("Recorded sleep duration",f"{mins//60}h {mins%60}m"))
            if s.get("quality") not in (None,"not_recorded"):
                facts.append(fact("Recorded sleep quality",human(s["quality"])))
        if r:
            for key in ("energy","mood"):
                if r.get(key) not in (None,"not_recorded"):
                    facts.append(fact("Recorded "+key,human(r[key])))
        return response(intent,"These are your self-recorded journal fields for the selected date, not an assessment." if facts else "There are no sleep or recovery values recorded for this date.","Sleep & recovery journal",facts,[action("/sleep","Review your journal")],savable=False)
    if intent=="hydration":
        return response(intent,"The hydration journal is an optional place to review water entries. There is no required quantity or target in the copilot.",None,actions=[action("/hydration","Open hydration journal")],savable=False)
    if intent=="period":
        return response(intent,"For privacy, the copilot does not read or repeat menstrual cycle records. You can review, edit or delete them in the optional period tracker.",None,actions=[action("/period","Open period tracker")],savable=False)
    if intent=="memory":
        facts=[fact("Memory enabled", "Yes" if consents.get("copilot_memory") else "No")]
        if consents.get("copilot_memory"):
            facts.extend([fact("Workout location",human(prefs["location"])),fact("Recipe preference",human(prefs["meal_style"]))])
        return response(intent,"Use the memory controls to choose which preferences to keep. Saving supported replies is optional and private check-ins are never saved in chat history.","Copilot memory",facts,savable=False)
    if intent=="scope":
        return response(intent,"This copilot helps you review saved schedules, meal ideas and journals. It does not provide body-weight targets, diet or resistance prescriptions, or medical decisions. For individualized health questions, ask a qualified professional or trusted adult.",None,actions=[action("/","Open dashboard")],savable=False)
    return response("help","I use local intent matching, not an unrestricted language model. Try: What's my workout today? Show my recent workout summary. What meals have I planned? Browse recipes. How do I reschedule? Show my sleep journal.",None,savable=False)

def public_history(doc):
    return {"id":str(doc["_id"]),"intent":doc["intent"],"question":doc["question"],
            "reply":doc["reply"],"date":doc["date"],"created_at":doc["created_at"].isoformat()}

@bp.get("/state")
@authenticated()
def state(uid):
    enabled=bool(current_user().get("consents",{}).get("copilot_memory"))
    prefs=preferences(uid,enabled)
    rows=list(current_app.db.ai_conversations.find({"user_id":uid,"kind":"copilot_reply"}).sort("created_at",-1).limit(MAX_HISTORY)) if enabled else []
    return jsonify(memory_enabled=enabled,preferences=prefs,history=[public_history(r) for r in rows],
                   mode="local_intent",history_limit=MAX_HISTORY)

@bp.put("/preferences")
@authenticated()
def save_preferences(uid):
    if not current_user().get("consents",{}).get("copilot_memory"):
        return jsonify(error="Enable copilot memory first."),403
    d=body()
    if not d or not set(d)<=set(PREFERENCES):
        raise ValueError("Select supported preferences only.")
    merged=preferences(uid,True)
    for key,value in d.items():
        merged[key]=choice(value,PREFERENCES[key])
    current_app.db.copilot_preferences.update_one({"user_id":uid},{"$set":{**merged,"updated_at":now()},"$setOnInsert":{"created_at":now()}},upsert=True)
    return jsonify(preferences=merged)

@bp.post("/ask")
@authenticated()
def ask(uid):
    d=body()
    chosen=d.get("intent")
    query=d.get("question")
    if chosen is not None:
        if query is not None:
            raise ValueError("Choose either a question or a suggested action.")
        if not isinstance(chosen,str) or chosen not in LABELS:
            raise ValueError("Choose a supported question.")
        intent=chosen
    else:
        if not isinstance(query,str) or not query.strip() or len(query)>300:
            raise ValueError("Enter a question of 1–300 characters.")
        intent=classify(query)
    selected=parse_date(d.get("date",datetime.now(timezone.utc).date().isoformat()),past=True)
    save=d.get("save",False)
    if not isinstance(save,bool):
        raise ValueError("Save must be a true or false choice.")
    consents=current_user().get("consents",{})
    if save and not consents.get("copilot_memory"):
        return jsonify(error="Enable copilot memory before saving replies."),403
    reply=build_response(uid,intent,selected,consents)
    reply["reference_date"]=selected.isoformat()
    saved=False
    # Persist only canonical supported-question labels, not the user's raw free text.
    if save and reply["savable"]:
        record={"user_id":uid,"kind":"copilot_reply","intent":intent,"question":LABELS[intent],
                "reply":reply,"date":selected.isoformat(),"created_at":now()}
        current_app.db.ai_conversations.insert_one(record)
        old=list(current_app.db.ai_conversations.find({"user_id":uid,"kind":"copilot_reply"},{"_id":1}).sort("created_at",-1).skip(MAX_HISTORY))
        if old:
            current_app.db.ai_conversations.delete_many({"user_id":uid,"_id":{"$in":[r["_id"] for r in old]}})
        saved=True
    return jsonify(reply=reply,saved=saved)

@bp.delete("/history/<entry_id>")
@authenticated()
def remove_history(uid,entry_id):
    if not ObjectId.is_valid(entry_id):
        return jsonify(error="Saved reply not found."),404
    result=current_app.db.ai_conversations.delete_one({"user_id":uid,"kind":"copilot_reply","_id":ObjectId(entry_id)})
    if not result.deleted_count:
        return jsonify(error="Saved reply not found."),404
    return jsonify(message="Saved reply deleted.")

@bp.delete("/history")
@authenticated()
def clear_history(uid):
    current_app.db.ai_conversations.delete_many({"user_id":uid,"kind":"copilot_reply"})
    return jsonify(message="Saved copilot replies deleted.")

@bp.delete("/memory")
@authenticated()
def clear_memory(uid):
    current_app.db.ai_conversations.delete_many({"user_id":uid,"kind":"copilot_reply"})
    current_app.db.copilot_preferences.delete_many({"user_id":uid})
    return jsonify(message="Copilot preferences and saved replies deleted.")

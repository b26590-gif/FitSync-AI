"""Rule-based starter plan generator. Safe by design: no auto-escalation, rest days always included."""
STRENGTH_TYPES = {"full_body", "upper", "lower", "core"}
TITLES = {"full_body": "Full-body strength", "upper": "Upper-body strength", "lower": "Lower-body strength",
          "core": "Core stability", "cardio": "Cardio", "mobility": "Mobility", "yoga": "Gentle yoga",
          "active_recovery": "Active recovery", "rest": "Rest day"}
WHY = {"full_body": "Trains all major muscle groups so every session builds a balanced base.",
       "upper": "Focuses on chest, back and shoulders while legs recover.",
       "lower": "Focuses on legs and hips while the upper body recovers.",
       "core": "Builds trunk control that supports every other movement.",
       "cardio": "Builds stamina at a pace where you can still hold a conversation.",
       "mobility": "Improves joint range of motion and eases stiffness.",
       "yoga": "Combines flexibility, breathing and balance at a gentle pace.",
       "active_recovery": "Light movement that helps you recover without adding stress.",
       "rest": "Rest is part of progress. Your body adapts while you recover."}
# (name, equipment, tag)
CATALOG = {
    "full_body": [("Bodyweight squat", "none", ""), ("Incline or wall push-up", "none", ""), ("Glute bridge", "none", ""),
                  ("Dumbbell row", "dumbbells", ""), ("Goblet squat", "dumbbells", ""), ("Machine chest press", "machines", ""),
                  ("Lat pulldown", "machines", ""), ("Leg press", "machines", ""), ("Plank", "none", "")],
    "upper": [("Incline or wall push-up", "none", ""), ("Dumbbell shoulder press", "dumbbells", ""), ("Dumbbell row", "dumbbells", ""),
              ("Band pull-apart", "bands", ""), ("Machine chest press", "machines", ""), ("Lat pulldown", "machines", ""), ("Plank", "none", "")],
    "lower": [("Bodyweight squat", "none", ""), ("Glute bridge", "none", ""), ("Reverse lunge", "none", ""),
              ("Goblet squat", "dumbbells", ""), ("Romanian deadlift", "dumbbells", ""), ("Leg press", "machines", ""), ("Calf raise", "none", "")],
    "core": [("Dead bug", "none", ""), ("Bird dog", "none", ""), ("Plank", "none", ""), ("Side plank (knees down to start)", "none", ""), ("Glute bridge", "none", "")],
    "cardio": [("Brisk walk", "none", "walking"), ("Low-impact marching", "none", "cardio"), ("Stationary bike", "stationary_bike", "cycling"),
               ("Treadmill walk or jog intervals", "treadmill", "cardio")],
    "mobility": [("Cat-cow", "none", ""), ("World's greatest stretch", "none", ""), ("Hip circles", "none", ""),
                 ("Thoracic rotation", "none", ""), ("Shoulder circles", "none", "")],
    "yoga": [("Child's pose", "none", ""), ("Downward dog", "none", ""), ("Gentle sun salutation", "none", ""),
             ("Warrior II", "none", ""), ("Cobra pose", "none", "")],
    "active_recovery": [("Easy walk", "none", "walking"), ("Gentle full-body stretching", "none", ""), ("Foam rolling", "mat", "")],
}
RX = {"complete_beginner": ("2 sets × 8–10 reps", "Very light or bodyweight. Focus on form and control."),
      "beginner": ("2–3 sets × 8–12 reps", "Light to moderate effort. Stop 2–3 reps before it feels hard."),
      "intermediate": ("3 sets × 8–12 reps", "Moderate effort with good form on every rep."),
      "advanced": ("3–4 sets × 6–12 reps", "Challenging but controlled. Quality over load.")}

def session_types(n, exp, goals):
    beg = exp in ("complete_beginner", "beginner")
    base = (["full_body", "cardio", "full_body", "mobility", "core", "yoga"] if beg
            else ["upper", "lower", "cardio", "full_body", "core", "mobility"])
    seq = ["full_body"] if n == 1 else base[:n]
    if n >= 2:
        if {"improve_flexibility", "improve_mobility"} & set(goals) and not {"mobility", "yoga"} & set(seq):
            seq[-1] = "mobility"
        if "improve_stamina" in goals and "cardio" not in seq:
            seq[1] = "cardio"
    return seq

def allowed(p):
    eq = set(p.get("equipment", [])) | {"none"}
    if p["location"] in ("gym", "both"):
        eq |= {"machines", "dumbbells", "stationary_bike", "treadmill", "bench"}
    return eq

def pick(kind, p, offset, count):
    eq, prefs = allowed(p), set(p.get("exercise_prefs", []))
    items = [i for i in CATALOG[kind] if i[1] in eq]
    items.sort(key=lambda i: 0 if i[2] and i[2] in prefs else 1)
    if kind in STRENGTH_TYPES and items:
        k = offset % len(items); items = items[k:] + items[:k]
    return items[:count]

def generate_plan(p, age_group):
    exp, dur = p["experience"], p["duration"]
    days = sorted(p["days"])
    seq = session_types(len(days), exp, p["goals"])
    sets_reps, effort = RX[exp]
    template = []
    for d in range(7):
        if d not in days:
            template.append({"day": d, "type": "rest", "title": TITLES["rest"], "duration": 0, "why": WHY["rest"], "exercises": []})
            continue
        kind = seq[days.index(d)]
        minutes = min(dur, 30) if kind == "active_recovery" else min(dur, 45) if kind in ("mobility", "yoga") else dur
        if kind in STRENGTH_TYPES:
            ex = [{"name": n, "prescription": sets_reps, "note": effort} for n, _, _ in pick(kind, p, d, max(3, min(6, minutes // 10)))]
        elif kind == "cardio":
            ex = [{"name": n, "prescription": f"{max(10, minutes - 10)} min easy to moderate pace", "note": "You should be able to talk comfortably."} for n, _, _ in pick(kind, p, d, 1)]
        else:
            ex = [{"name": n, "prescription": "30–45 seconds, each side", "note": "Move gently and never into pain."} for n, _, _ in pick(kind, p, d, 4)]
        template.append({"day": d, "type": kind, "title": TITLES[kind], "duration": minutes, "why": WHY[kind],
                         "warmup": "5 minutes of easy walking and joint circles first.", "exercises": ex})
    notes = ["Progression follows how you feel and perform. Resistance only changes with your confirmation.",
             "Missed a session? Reschedule it. Workouts are never doubled up to catch up.",
             "Pain, unusual fatigue or poor recovery means pause or swap to gentler movement."]
    if exp in ("complete_beginner", "beginner") or age_group == "13_17":
        notes.append("Consider a qualified trainer to check your form, especially when starting out.")
    if age_group == "13_17":
        notes.append("Focus on strength, energy, movement and healthy development rather than body weight.")
    if p.get("limitations"):
        notes.append("You noted limitations. Choose pain-free variations and check with a healthcare professional if unsure.")
    return {"template": template, "notes": notes, "status": "active"}

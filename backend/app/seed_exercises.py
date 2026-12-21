"""Starter exercise library (public reference data, no user data). Admin tooling arrives in a later phase."""
import re
WARM = {"strength": "5 minutes of easy walking or marching, then 1–2 light practice sets.", "core": "2–3 minutes of gentle cat-cow and hip circles.",
        "cardio": "3–5 minutes at a very easy pace before settling into your effort.", "mobility": "1–2 minutes of easy walking to warm up.",
        "yoga": "Start with a few slow breaths and gentle joint circles.", "recovery": "No special warm-up needed. Start slowly."}
SAFE = {"strength": "Stop if you feel sharp pain, dizziness or pinching in a joint. Use a lighter option and keep your breathing steady.",
        "core": "Keep breathing and stop if your lower back hurts. Shorter holds with good form beat long holds with poor form.",
        "cardio": "Keep a pace where you can talk. Slow down or stop if you feel dizzy, chest discomfort or unusual breathlessness.",
        "mobility": "Move within a comfortable range. Stretching should never be painful.",
        "yoga": "Never force a pose. Use blocks, cushions or a wall for support, and skip poses that hurt.",
        "recovery": "Keep the effort easy. This session is about feeling better, not working harder."}
# name | muscles | difficulty | equipment | type | location | form cues (;) | common mistakes (;) | beginner alternative
D = """Bodyweight squat|quads,glutes,core|beginner|none|strength|both|Feet shoulder-width apart;Sit hips back and down with chest up;Press through the whole foot to stand|Knees caving inward;Heels lifting off the floor|Sit-to-stand from a chair
Incline or wall push-up|chest,shoulders,triceps|beginner|none|strength|both|Hands slightly wider than shoulders;Keep body in one straight line;Lower chest toward the surface under control|Sagging hips;Flaring elbows wide|Wall push-up with feet close to the wall
Glute bridge|glutes,hamstrings,core|beginner|none|strength|both|Lie on back with knees bent;Squeeze glutes to lift hips;Pause briefly at the top|Arching the lower back;Pushing through the toes|Smaller lifts with a longer pause
Dumbbell row|back,biceps|beginner|dumbbells|strength|both|Hinge forward with a flat back;Pull elbow toward your hip;Lower slowly|Twisting the torso;Shrugging the shoulder up|Row with a light water bottle
Goblet squat|quads,glutes,core|beginner|dumbbells|strength|both|Hold the weight at your chest;Sit between your hips keeping chest tall;Drive up through the heels|Leaning forward;Rushing the lowering phase|Bodyweight squat
Machine chest press|chest,shoulders,triceps|beginner|machines|strength|gym|Set the seat so handles are at mid-chest;Press out without locking elbows;Return slowly|Shoulders rolling forward;Bouncing the weight|Incline or wall push-up
Lat pulldown|back,biceps|beginner|machines|strength|gym|Sit tall and pull the bar to upper chest;Lead with your elbows;Control the way up|Leaning far back;Pulling behind the neck|Band pull-apart
Leg press|quads,glutes|beginner|machines|strength|gym|Feet shoulder-width on the platform;Lower until knees are about 90 degrees;Press without locking knees|Lower back lifting off the seat;Locking the knees hard|Bodyweight squat
Plank|core,shoulders|beginner|none|core|both|Elbows under shoulders;Body in a straight line;Breathe steadily|Sagging hips;Holding your breath|Plank on knees or against a wall
Dumbbell shoulder press|shoulders,triceps|intermediate|dumbbells|strength|both|Ribs down and core braced;Press up in a slight arc;Lower with control|Arching the lower back;Using momentum from the legs|Seated press with lighter weights
Band pull-apart|upper back,rear shoulders|beginner|bands|strength|both|Arms straight in front of you;Pull the band apart squeezing shoulder blades;Return slowly|Shrugging shoulders;Letting the band snap back|Use a lighter band
Reverse lunge|quads,glutes|intermediate|none|strength|both|Step back and lower both knees;Keep torso tall;Push through the front heel|Front knee collapsing inward;Short, unstable steps|Supported lunge holding a chair
Romanian deadlift|hamstrings,glutes,lower back|intermediate|dumbbells|strength|both|Push hips back with soft knees;Keep weights close to legs;Stand by squeezing glutes|Rounding the back;Turning it into a squat|Hip hinge with no weight
Calf raise|calves|beginner|none|strength|both|Rise onto the balls of your feet;Pause at the top;Lower slowly|Bouncing;Rolling to the outside of the feet|Hold a wall for balance
Dead bug|core|beginner|none|core|both|Lower back stays gently pressed down;Move opposite arm and leg slowly;Breathe out as you extend|Back arching;Moving too fast|Move only the legs
Bird dog|core,glutes,lower back|beginner|none|core|both|Hands under shoulders, knees under hips;Reach opposite arm and leg;Keep hips level|Rotating the hips;Lifting the leg too high|Lift just the arm or just the leg
Side plank (knees down to start)|obliques,core|beginner|none|core|both|Elbow under shoulder;Lift hips so body is in a line;Keep neck relaxed|Hips dropping;Rolling forward|Shorter holds
Brisk walk|cardio,legs|beginner|none|cardio|both|Stand tall with relaxed shoulders;Swing arms naturally;Pick a pace where you can talk|Overstriding;Slouching|Shorter, slower walk
Low-impact marching|cardio,legs|beginner|none|cardio|both|Lift knees to a comfortable height;Swing opposite arms;Stay light on your feet|Leaning back;Holding your breath|March more slowly
Stationary bike|quads,cardio|beginner|stationary_bike|cardio|gym|Seat at hip height;Keep light resistance;Stay relaxed in shoulders|Seat too low;Gripping the handlebars tightly|Lower resistance
Treadmill walk or jog intervals|cardio,legs|intermediate|treadmill|cardio|gym|Alternate easy and moderate effort;Land softly;Hold the rails only if needed|Starting too fast;Looking down|Walk only
Cat-cow|spine,core|beginner|none|mobility|both|Move with your breath;Round then arch gently;Keep movements small if tight|Forcing the range;Moving too fast|Seated cat-cow
World's greatest stretch|hips,hamstrings,upper back|beginner|none|mobility|both|Step into a lunge;Rotate your chest toward the front knee;Breathe out into the stretch|Rushing;Collapsing the back knee|Smaller lunge
Hip circles|hips|beginner|none|mobility|both|Stand tall holding a wall;Draw slow circles with the knee;Switch directions|Swinging fast;Leaning sideways|Seated hip circles
Thoracic rotation|upper back|beginner|none|mobility|both|Hands behind head, hips still;Rotate from the mid-back;Follow your elbow with your eyes|Twisting the lower back;Pulling on the neck|Seated rotation
Shoulder circles|shoulders|beginner|none|mobility|both|Draw big slow circles;Keep ribs down;Breathe normally|Shrugging;Going too fast|Smaller circles
Child's pose|back,hips|beginner|none|yoga|both|Sit back toward heels;Reach arms forward;Let your breath slow|Forcing hips down;Holding tension in the neck|Place a cushion under hips
Downward dog|shoulders,hamstrings,calves|beginner|none|yoga|both|Hips high and back long;Bend knees as needed;Press the floor away|Rounded back;Locked knees|Dog pose with hands on a wall
Gentle sun salutation|full body|beginner|none|yoga|both|Link each move with a breath;Move slowly;Skip any step that hurts|Rushing;Holding the breath|Half sun salutation
Warrior II|legs,hips,shoulders|intermediate|none|yoga|both|Front knee over ankle;Arms level at shoulder height;Relax your shoulders|Front knee collapsing in;Leaning forward|Shorter stance
Cobra pose|back,chest|beginner|none|yoga|both|Hands under shoulders;Lift chest using back muscles;Keep neck long|Crunching the neck;Pushing up with the arms only|Sphinx pose on the forearms
Easy walk|cardio,legs|beginner|none|recovery|both|Choose a relaxed pace;Breathe through your nose if you can;Enjoy it|Turning it into a workout;Pushing through tiredness|Shorter walk
Gentle full-body stretching|full body|beginner|none|recovery|both|Ease into each stretch;Hold 30–45 seconds;Breathe slowly|Bouncing;Stretching into pain|Fewer stretches, shorter holds
Foam rolling|muscles|beginner|mat|recovery|both|Roll slowly over large muscles;Pause on tender spots for a few breaths;Avoid joints and the lower back|Rolling too fast;Pressing into sharp pain|Use a soft ball or gentle self-massage"""

def slug(n): return re.sub(r"[^a-z0-9]+", "-", n.lower()).strip("-")

def docs():
    out = []
    for line in D.splitlines():
        n, m, df, eq, ty, loc, form, mis, alt = line.split("|")
        out.append({"slug": slug(n), "name": n, "muscle_groups": m.split(","), "difficulty": df, "equipment": eq, "type": ty,
                    "location": loc, "form": form.split(";"), "mistakes": mis.split(";"), "warmup": WARM[ty], "alternative": alt,
                    "safety": SAFE[ty], "media": None})
    return out

def seed(db):
    db.exercises.create_index("slug", unique=True)
    if db.exercises.count_documents({}) == 0:
        db.exercises.insert_many(docs())

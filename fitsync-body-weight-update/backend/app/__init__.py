import os
from datetime import timedelta
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from pymongo import MongoClient

jwt = JWTManager()
limiter = Limiter(key_func=get_remote_address, default_limits=["300 per hour"], storage_uri="memory://")

# Collections holding per-user data; all carry a user_id field (used for export/deletion).
USER_COLLECTIONS = [
    "user_profiles", "user_preferences", "workout_plans", "workout_sessions", "exercise_logs",
    "progression_history", "meal_plans", "nutrition_logs", "cycle_logs", "symptom_logs",
    "hydration_logs", "sleep_logs", "recovery_logs", "habits", "habit_logs", "mood_logs",
    "notifications", "achievements", "ai_conversations", "user_feedback", "recipe_favorites", "copilot_preferences", "calendar_events", "reminder_preferences", "reminder_dismissals", "health_records",
]

def create_app(config=None):
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=os.getenv("SECRET_KEY", "dev-only-secret-change-me-please-32b"),
        JWT_SECRET_KEY=os.getenv("JWT_SECRET_KEY", "dev-only-jwt-secret-change-me-32b"),
        JWT_ACCESS_TOKEN_EXPIRES=timedelta(hours=12),
        MONGO_URI=os.getenv("MONGO_URI", "mongodb://localhost:27017"),
        MONGO_DB=os.getenv("MONGO_DB", "fitsync"),
        CORS_ORIGINS=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
        DEBUG_RETURN_TOKENS=os.getenv("DEBUG_RETURN_TOKENS") == "1",
    )
    if config:
        app.config.update(config)

    if app.config.get("MONGO_CLIENT"):
        client = app.config["MONGO_CLIENT"]
    elif os.getenv("USE_MOCK_DB") == "1":  # local demo only: in-memory DB, data resets on restart
        import mongomock
        client = mongomock.MongoClient()
    else:
        client = MongoClient(app.config["MONGO_URI"])
    app.db = client[app.config["MONGO_DB"]]
    app.db.users.create_index("email", unique=True)
    for name in USER_COLLECTIONS:
        app.db[name].create_index([("user_id", 1), ("created_at", -1)])

    app.db.cycle_logs.create_index([("user_id", 1), ("start_date", -1)])
    app.db.symptom_logs.create_index([("user_id", 1), ("date", 1)], unique=True)

    app.db.meal_plans.create_index([("user_id", 1), ("date", 1), ("slot", 1)], unique=True, sparse=True)
    app.db.recipe_favorites.create_index([("user_id", 1), ("recipe_id", 1)], unique=True)
    app.db.hydration_logs.create_index([("user_id", 1), ("date", 1)])
    for name in ("sleep_logs", "recovery_logs"):
        app.db[name].create_index([("user_id", 1), ("date", 1)], unique=True, sparse=True)

    app.db.copilot_preferences.create_index("user_id", unique=True)
    app.db.ai_conversations.create_index([("user_id", 1), ("kind", 1), ("created_at", -1)])

    app.db.calendar_events.create_index([("user_id",1),("date",1)])
    app.db.habits.create_index([("user_id",1),("kind",1)],unique=True,sparse=True)
    app.db.habit_logs.create_index([("user_id",1),("habit_id",1),("date",1)],unique=True,sparse=True)
    app.db.mood_logs.create_index([("user_id",1),("date",1)],unique=True,sparse=True)
    app.db.health_records.create_index("user_id",unique=True)
    app.db.reminder_preferences.create_index("user_id",unique=True)
    app.db.reminder_dismissals.create_index([("user_id",1),("reminder_id",1),("date",1)],unique=True)
    app.db.notifications.create_index([("user_id",1),("kind",1),("time",1)])

    from .seed_exercises import seed
    seed(app.db)

    CORS(app, origins=app.config["CORS_ORIGINS"])
    jwt.init_app(app)
    limiter.init_app(app)
    if app.config.get("TESTING"):
        limiter.enabled = False

    from .auth import bp as auth_bp
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    from .profile import bp as profile_bp
    app.register_blueprint(profile_bp, url_prefix="/api/profile")
    from .exercises import bp as ex_bp
    from .workouts import bp as wo_bp
    app.register_blueprint(ex_bp, url_prefix="/api/exercises")
    app.register_blueprint(wo_bp, url_prefix="/api/workouts")

    from .cycle import bp as cycle_bp
    from .progress import bp as progress_bp
    app.register_blueprint(cycle_bp, url_prefix="/api/cycle")
    app.register_blueprint(progress_bp, url_prefix="/api/progress")

    from .nutrition import bp as nutrition_bp
    from .wellness import bp as wellness_bp
    app.register_blueprint(nutrition_bp, url_prefix="/api/nutrition")
    app.register_blueprint(wellness_bp, url_prefix="/api/wellness")

    from .copilot import bp as copilot_bp
    app.register_blueprint(copilot_bp, url_prefix="/api/copilot")

    from .calendar_view import bp as cal_bp
    from .lifestyle import bp as lifestyle_bp
    from .reminders import bp as reminders_bp
    app.register_blueprint(cal_bp,url_prefix="/api/calendar")
    app.register_blueprint(lifestyle_bp,url_prefix="/api/lifestyle")
    app.register_blueprint(reminders_bp,url_prefix="/api/reminders")

    from .health_record import bp as health_record_bp
    app.register_blueprint(health_record_bp,url_prefix="/api/health-record")

    from .reports import bp as reports_bp
    app.register_blueprint(reports_bp,url_prefix="/api/reports")
    # Support bounded report queries without loading raw workout or journal contents.
    app.db.workout_sessions.create_index([("user_id",1),("date",1),("status",1)])
    app.db.habit_logs.create_index([("user_id",1),("date",1),("status",1)])

    @app.after_request
    def prevent_private_caching(response):
        if request.path.startswith(("/api/cycle", "/api/progress", "/api/auth", "/api/nutrition", "/api/wellness", "/api/copilot", "/api/calendar", "/api/lifestyle", "/api/reminders", "/api/reports", "/api/health-record")):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/health")
    def health():
        return jsonify(status="ok")

    @app.errorhandler(429)
    def too_many(_):
        return jsonify(error="Too many requests, please slow down."), 429

    return app

"""Flexible meal planning, recipe catalog, favorites and grocery lists."""
from flask import Blueprint, current_app, jsonify
from .recipes import RECIPES, BY_ID
from .wellness_common import authenticated, parse_date, date_range, body, choice, text_value, public, between, upsert, now

bp = Blueprint("nutrition", __name__)
SLOTS = {"breakfast", "lunch", "dinner", "snack"}

@bp.get("/recipes")
@authenticated()
def recipes(uid):
    favorites = current_app.db.recipe_favorites.find({"user_id": uid})
    return jsonify(recipes=RECIPES, favorites=[f["recipe_id"] for f in favorites if f.get("recipe_id") in BY_ID])

@bp.put("/recipes/<recipe_id>/favorite")
@authenticated()
def favorite(uid, recipe_id):
    if recipe_id not in BY_ID:
        return jsonify(error="Recipe not found."), 404
    key = {"user_id": uid, "recipe_id": recipe_id}
    current_app.db.recipe_favorites.update_one(key, {"$setOnInsert": {"created_at": now()}}, upsert=True)
    return jsonify(favorite=True)

@bp.delete("/recipes/<recipe_id>/favorite")
@authenticated()
def unfavorite(uid, recipe_id):
    current_app.db.recipe_favorites.delete_one({"user_id": uid, "recipe_id": recipe_id})
    return jsonify(favorite=False)

@bp.get("/plan")
@authenticated()
def plan(uid):
    start, end = date_range()
    records = list(current_app.db.meal_plans.find(between(uid, start, end)).sort("date", 1))
    grocery = {}
    for item in records:
        recipe = BY_ID.get(item.get("recipe_id"))
        ingredients = recipe["ingredients"] if recipe else item.get("ingredients", [])
        for ingredient in ingredients:
            grocery[ingredient.casefold()] = ingredient
    return jsonify(meals=[public(r) for r in records], grocery=sorted(grocery.values(), key=str.casefold))

@bp.put("/plan/<day>/<slot>")
@authenticated()
def save_meal(uid, day, slot):
    parse_date(day)
    choice(slot, SLOTS)
    d = body()
    recipe_id = d.get("recipe_id")
    if recipe_id is not None:
        if not isinstance(recipe_id, str) or recipe_id not in BY_ID or slot not in BY_ID[recipe_id]["slots"]:
            raise ValueError("Choose a recipe for this meal.")
        fields = {"recipe_id": recipe_id, "title": BY_ID[recipe_id]["title"], "ingredients": BY_ID[recipe_id]["ingredients"]}
    else:
        ingredients = d.get("ingredients", [])
        if not isinstance(ingredients, list) or len(ingredients) > 30:
            raise ValueError("Enter up to 30 grocery items.")
        items = [text_value(i, 80, required=True) for i in ingredients]
        fields = {"recipe_id": None, "title": text_value(d.get("title"), 100, required=True), "ingredients": items}
    key = {"user_id": uid, "date": day, "slot": slot}
    return jsonify(meal=upsert(current_app.db.meal_plans, key, fields))

@bp.delete("/plan/<day>/<slot>")
@authenticated()
def delete_meal(uid, day, slot):
    parse_date(day)
    choice(slot, SLOTS)
    current_app.db.meal_plans.delete_one({"user_id": uid, "date": day, "slot": slot})
    return jsonify(message="Meal removed from plan.")

@bp.delete("/data")
@authenticated()
def clear_meals(uid):
    current_app.db.meal_plans.delete_many({"user_id": uid})
    current_app.db.recipe_favorites.delete_many({"user_id": uid})
    return jsonify(message="Meal plans and recipe favorites deleted.")

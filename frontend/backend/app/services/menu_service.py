"""app/services/menu_service.py — CRUD + auto-prediction for menus"""

import logging
import re
import unicodedata
from datetime import date, datetime, timezone

import httpx
import ulid as ulid_lib
from sqlalchemy import and_, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.models.menu import Menu
from app.models.recipe import Recipe
from app.schemas.menu import MenuCreate, MenuUpdate

logger = logging.getLogger("smartcanteen")

WEATHER_DEFAULTS = {"temperature": 12.0, "humidite": 65.0, "vent": 3.0}


def _is_sqlite_session(db: AsyncSession) -> bool:
    bind = db.get_bind()
    return bind is not None and bind.dialect.name == "sqlite"


async def _next_id_sqlite(db: AsyncSession, model: type[Menu] | type[Recipe]) -> int:
    current_max = await db.scalar(select(func.max(model.id)))
    return int(current_max or 0) + 1


def _recipe_slug(code_plat: str, nom_plat: str) -> str:
    base = f"{code_plat}-{nom_plat}".strip().lower()
    base = unicodedata.normalize("NFD", base)
    base = "".join(ch for ch in base if unicodedata.category(ch) != "Mn")
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")
    return base or f"recipe-{code_plat.lower()}"


async def get_or_create_recipe_for_menu(db: AsyncSession, code_plat: str, nom_plat: str) -> Recipe:
    slug = _recipe_slug(code_plat, nom_plat)
    recipe = (
        await db.execute(select(Recipe).where(Recipe.slug == slug))
    ).scalar_one_or_none()
    if recipe is not None:
        return recipe

    recipe_kwargs: dict[str, object] = {
        "ulid": str(ulid_lib.new()),
        "slug": slug,
        "name": nom_plat,
        "code_plat": code_plat,
    }
    recipe_kwargs["id"] = await _next_id_sqlite(db, Recipe)

    recipe = Recipe(
        **recipe_kwargs,
    )
    db.add(recipe)
    await db.flush()
    await db.refresh(recipe)
    return recipe


async def list_menus_between(db: AsyncSession, from_date: date, to_date: date) -> list[Menu]:
    stmt = (
        select(Menu)
        .options(selectinload(Menu.recipe))
        .where(and_(Menu.date >= from_date, Menu.date <= to_date))
        .order_by(Menu.date, Menu.secteur)
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_menu_by_ulid(db: AsyncSession, menu_ulid: str) -> Menu | None:
    stmt = select(Menu).options(selectinload(Menu.recipe)).where(Menu.ulid == menu_ulid)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def create_menu(db: AsyncSession, data: MenuCreate, created_by_id: int) -> Menu:
    recipe = await get_or_create_recipe_for_menu(db, data.code_plat, data.nom_plat)
    menu_kwargs: dict[str, object] = {
        "ulid": str(ulid_lib.new()),
        "date": data.date,
        "secteur": data.secteur,
        "code_plat": data.code_plat,
        "nom_plat": data.nom_plat,
        "entree": data.entree,
        "dessert": data.dessert,
        "is_ferie": data.is_ferie,
        "is_vacances": data.is_vacances,
        "planned_servings": data.planned_servings,
        "recipe_id": recipe.id,
        "created_by": created_by_id,
    }
    menu_kwargs["id"] = await _next_id_sqlite(db, Menu)

    menu = Menu(
        **menu_kwargs,
    )
    db.add(menu)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ValueError(f"Un menu existe déjà pour le {data.date} secteur {data.secteur}.")

    await db.refresh(menu)
    await run_prediction(db, menu)
    return menu


async def update_menu(db: AsyncSession, menu: Menu, data: MenuUpdate) -> Menu:
    ai_fields_changed = False
    changed = data.model_fields_set

    if "code_plat" in changed and data.code_plat != menu.code_plat:
        menu.code_plat = data.code_plat
        ai_fields_changed = True
    if "nom_plat" in changed and data.nom_plat != menu.nom_plat:
        menu.nom_plat = data.nom_plat
        ai_fields_changed = True
    if "is_ferie" in changed and data.is_ferie != menu.is_ferie:
        menu.is_ferie = data.is_ferie
        ai_fields_changed = True
    if "is_vacances" in changed and data.is_vacances != menu.is_vacances:
        menu.is_vacances = data.is_vacances
        ai_fields_changed = True
    if "planned_servings" in changed:
        menu.planned_servings = data.planned_servings
    # entree/dessert: use model_fields_set so explicit null clears the field
    if "entree" in changed:
        menu.entree = data.entree
    if "dessert" in changed:
        menu.dessert = data.dessert
    if "recipe_ulid" in changed:
        if data.recipe_ulid is None:
            menu.recipe_id = None
        else:
            recipe = (
                await db.execute(select(Recipe).where(Recipe.ulid == data.recipe_ulid))
            ).scalar_one_or_none()
            if recipe is None:
                raise ValueError("Recette introuvable.")
            menu.recipe_id = recipe.id

    if {"code_plat", "nom_plat"} & changed and menu.recipe_id is None:
        recipe = await get_or_create_recipe_for_menu(db, menu.code_plat, menu.nom_plat)
        menu.recipe_id = recipe.id

    await db.flush()
    await db.refresh(menu)

    if ai_fields_changed:
        await run_prediction(db, menu)

    return menu


async def delete_menu(db: AsyncSession, menu: Menu) -> None:
    await db.delete(menu)
    await db.flush()


async def run_prediction(db: AsyncSession, menu: Menu) -> None:
    settings = get_settings()
    weather = await _fetch_weather(menu.date, settings.canteen_lat, settings.canteen_lon)

    payload = {
        "date": str(menu.date),
        "secteur": menu.secteur,
        "code_plat": menu.code_plat,
        "plat": menu.nom_plat,
        "is_ferie": menu.is_ferie,
        "is_vacances": menu.is_vacances,
        "temperature": weather["temperature"],
        "humidite": weather["humidite"],
        "vent": weather["vent"],
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(f"{settings.ai_api_url}/predictions", json=payload)

        if res.status_code == 200:
            data = res.json()
            menu.predicted_participation = data["taux_participation_predit"]
            menu.predicted_waste = data["taux_gaspillage_predit"]
            menu.predicted_at = datetime.now(timezone.utc)
            menu.predicted_error = None
        else:
            menu.predicted_participation = None
            menu.predicted_waste = None
            menu.predicted_at = None
            menu.predicted_error = f"AI {res.status_code}"

    except Exception as exc:
        logger.warning("Menu prediction failed for %s: %s", menu.ulid, exc)
        menu.predicted_participation = None
        menu.predicted_waste = None
        menu.predicted_at = None
        menu.predicted_error = str(exc)[:255]

    await db.flush()
    await db.refresh(menu)


async def _fetch_weather(menu_date: date, lat: float, lon: float) -> dict:
    today = date.today()
    base_url = (
        "https://archive-api.open-meteo.com/v1/archive"
        if menu_date < today
        else "https://api.open-meteo.com/v1/forecast"
    )
    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": str(menu_date),
        "end_date": str(menu_date),
        "daily": "temperature_2m_mean,relative_humidity_2m_mean,wind_speed_10m_max",
        "timezone": "Europe/Paris",
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.get(base_url, params=params)
        if res.status_code != 200:
            return WEATHER_DEFAULTS.copy()
        daily = res.json().get("daily", {})
        t = (daily.get("temperature_2m_mean") or [None])[0]
        h = (daily.get("relative_humidity_2m_mean") or [None])[0]
        v = (daily.get("wind_speed_10m_max") or [None])[0]
        return {
            "temperature": t if t is not None else WEATHER_DEFAULTS["temperature"],
            "humidite": h if h is not None else WEATHER_DEFAULTS["humidite"],
            "vent": v if v is not None else WEATHER_DEFAULTS["vent"],
        }
    except Exception:
        return WEATHER_DEFAULTS.copy()

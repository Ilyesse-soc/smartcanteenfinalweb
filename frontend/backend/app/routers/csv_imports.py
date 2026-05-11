"""app/routers/csv_imports.py — Import CSV (data-meteo.csv)"""

from __future__ import annotations

import csv
import io
import re
import unicodedata
from datetime import datetime, timedelta
from typing import Annotated, Any

import ulid as ulid_lib
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import desc, func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies.auth import require_role
from app.models.csv_import import CsvImport
from app.models.menu import Menu
from app.models.user import User
from app.schemas.csv_import import (
    CsvImportListItem,
    CsvImportListResponse,
    CsvImportResponse,
    CsvImportSource,
)
from app.services.menu_service import get_or_create_recipe_for_menu, run_prediction

router = APIRouter(prefix="/data", tags=["Data"])


def _is_sqlite_session(db: AsyncSession) -> bool:
    bind = db.get_bind()
    return bind is not None and bind.dialect.name == "sqlite"


async def _next_id(db: AsyncSession, model: type[CsvImport] | type[Menu]) -> int:
    current_max = await db.scalar(select(func.max(model.id)))
    return int(current_max or 0) + 1


def _normalize_header(value: str) -> str:
    v = value.strip().lower()
    v = unicodedata.normalize("NFD", v)
    v = "".join(ch for ch in v if unicodedata.category(ch) != "Mn")
    v = re.sub(r"\s+", "_", v)
    v = re.sub(r"[^a-z0-9_]", "_", v)
    v = re.sub(r"_+", "_", v)
    v = v.strip("_")
    return v


def _to_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if not isinstance(value, str):
        return None
    s = value.strip().replace(",", ".")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _parse_date_iso(value: str) -> datetime | None:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value or ""):
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return None


def _pick_default_row(
    rows: list[dict[str, str]],
) -> tuple[dict[str, str], str | None, int | None]:
    """Sélectionne la ligne la plus pertinente pour la prédiction.

    Priorité : demain + secteur=1 > demain + autre secteur > date max + secteur=1 > date max > première ligne.
    """
    if not rows:
        raise ValueError("Aucune ligne de données détectée dans le CSV.")

    tomorrow = (datetime.utcnow() + timedelta(days=1)).strftime("%Y-%m-%d")

    def _meta(r: dict[str, str]) -> tuple[str | None, datetime | None, int | None]:
        date_s = r.get("date")
        date_dt = _parse_date_iso(date_s) if date_s else None
        secteur_raw = _to_float(r.get("secteur"))
        secteur = int(round(secteur_raw)) if secteur_raw is not None else None
        return date_s, date_dt, secteur

    metas = [(_meta(r), r) for r in rows]

    # 1) Demain + secteur=1
    for (d_s, _dt, sec), r in metas:
        if d_s == tomorrow and sec == 1:
            return r, d_s, sec

    # 2) Demain + premier secteur disponible
    for (d_s, _dt, sec), r in metas:
        if d_s == tomorrow:
            return r, d_s, sec

    # 3) Date max + secteur=1
    dated = [((d_s, dt, sec), r) for (d_s, dt, sec), r in metas if dt is not None]
    sec1 = sorted([(m, r) for m, r in dated if m[2] == 1], key=lambda x: x[0][1], reverse=True)
    if sec1:
        (d_s, _dt, sec), r = sec1[0]
        return r, d_s, sec

    # 4) Date max globale
    dated_sorted = sorted(dated, key=lambda x: x[0][1], reverse=True)
    if dated_sorted:
        (d_s, _dt, sec), r = dated_sorted[0]
        return r, d_s, sec

    # 5) Fallback : première ligne
    r0 = rows[0]
    sec_raw = _to_float(r0.get("secteur"))
    sec0 = int(round(sec_raw)) if sec_raw is not None else None
    return r0, r0.get("date"), sec0


def _build_ai_payload(row: dict[str, str]) -> dict[str, Any]:
    """Construit le payload AiPredictionRequest depuis une ligne normalisée de data-meteo.csv."""
    # Secteur : 1, 2 ou 3 — défaut 1 si absent ou invalide
    secteur_raw = _to_float(row.get("secteur"))
    secteur = int(round(secteur_raw)) if secteur_raw is not None else 1
    if secteur not in (1, 2, 3):
        secteur = 1

    # Flags calendaires depuis commentaire_semaine
    commentaire = (row.get("commentaire_semaine") or "").upper()
    is_ferie = "FERIE" in commentaire
    is_vacances = "VACANCES" in commentaire

    payload: dict[str, Any] = {
        "secteur": secteur,
        "code_plat": row.get("code_plat") or "INCONNU",
        "is_ferie": is_ferie,
        "is_vacances": is_vacances,
    }

    for field in ("code_entree", "code_dessert", "plat", "date"):
        val = row.get(field)
        if val and val.strip():
            payload[field] = val.strip()

    return payload


async def _upsert_menus_from_rows(
    db: AsyncSession,
    rows: list[dict[str, str]],
    created_by_id: int,
) -> None:
    normalized: dict[tuple[str, int], dict[str, Any]] = {}
    touched_menus: list[Menu] = []
    next_menu_id = await _next_id(db, Menu)

    for row in rows:
        date_value = (row.get("date") or "").strip()
        parsed_date = _parse_date_iso(date_value)
        if parsed_date is None:
            continue

        secteur_raw = _to_float(row.get("secteur"))
        secteur = int(round(secteur_raw)) if secteur_raw is not None else None
        if secteur not in (1, 2, 3):
            continue

        commentaire = (row.get("commentaire_semaine") or "").upper()
        planned_servings = None
        for servings_key in ("planned_servings", "expected_guests", "nb_inscrits", "repas_prevus"):
            servings_raw = _to_float(row.get(servings_key))
            if servings_raw is not None:
                planned_servings = max(0, int(round(servings_raw)))
                break

        code_plat = (row.get("code_plat") or "INCONNU").strip() or "INCONNU"
        nom_plat = (row.get("plat") or "").strip() or f"Menu secteur {secteur}"
        recipe = await get_or_create_recipe_for_menu(db, code_plat, nom_plat)
        normalized[(date_value, secteur)] = {
            "date": parsed_date.date(),
            "secteur": secteur,
            "code_plat": code_plat,
            "nom_plat": nom_plat,
            "entree": (row.get("code_entree") or "").strip() or None,
            "dessert": (row.get("code_dessert") or "").strip() or None,
            "is_ferie": "FERIE" in commentaire,
            "is_vacances": "VACANCES" in commentaire,
            "planned_servings": planned_servings,
            "recipe_id": recipe.id,
        }

    if not normalized:
        return

    target_dates = [item["date"] for item in normalized.values()]
    existing = (
        await db.execute(select(Menu).where(Menu.date.in_(target_dates)))
    ).scalars().all()
    existing_by_key = {(menu.date.isoformat(), int(menu.secteur)): menu for menu in existing}

    for key, payload in normalized.items():
        menu = existing_by_key.get(key)
        if menu is None:
            menu_kwargs: dict[str, Any] = {
                "ulid": str(ulid_lib.new()),
                "date": payload["date"],
                "secteur": payload["secteur"],
                "code_plat": payload["code_plat"],
                "nom_plat": payload["nom_plat"],
                "entree": payload["entree"],
                "dessert": payload["dessert"],
                "is_ferie": payload["is_ferie"],
                "is_vacances": payload["is_vacances"],
                "planned_servings": payload["planned_servings"],
                "recipe_id": payload["recipe_id"],
                "created_by": created_by_id,
            }
            menu_kwargs["id"] = next_menu_id
            next_menu_id = int(next_menu_id or 0) + 1

            menu = Menu(
                **menu_kwargs,
            )
            db.add(menu)
            touched_menus.append(menu)
            continue

        menu.code_plat = payload["code_plat"]
        menu.nom_plat = payload["nom_plat"]
        menu.entree = payload["entree"]
        menu.dessert = payload["dessert"]
        menu.is_ferie = payload["is_ferie"]
        menu.is_vacances = payload["is_vacances"]
        menu.planned_servings = payload["planned_servings"]
        menu.recipe_id = payload["recipe_id"]
        touched_menus.append(menu)

    await db.flush()

    for menu in touched_menus:
        await run_prediction(db, menu)


@router.post("/csv-imports", response_model=CsvImportResponse)
async def import_csv(
    file: Annotated[UploadFile, File(...)],
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(require_role("admin"))],
) -> CsvImportResponse:
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "MISSING_FILE", "message": "Fichier manquant."},
        )

    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_ENCODING", "message": "CSV doit être encodé en UTF-8."},
        )

    sample = "\n".join(text.splitlines()[:5])
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except Exception:
        dialect = csv.excel

    reader = csv.reader(io.StringIO(text), dialect)
    try:
        headers_raw = next(reader)
    except StopIteration:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "EMPTY_CSV", "message": "CSV vide."},
        )

    headers = [_normalize_header(h) for h in headers_raw]
    if not any(headers):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_HEADERS", "message": "En-têtes CSV invalides."},
        )

    rows: list[dict[str, str]] = []
    for values in reader:
        if not values or all((v or "").strip() == "" for v in values):
            continue
        row: dict[str, str] = {}
        for idx, key in enumerate(headers):
            if not key:
                continue
            row[key] = (values[idx] if idx < len(values) else "").strip()
        rows.append(row)

    try:
        picked_row, selected_date, secteur_id = _pick_default_row(rows)
        payload = _build_ai_payload(picked_row)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_CSV", "message": str(e)},
        )

    entity_kwargs: dict[str, Any] = {
        "imported_by_ulid": current_user.ulid,
        "file_name": file.filename,
        "row_count": len(rows),
        "selected_date": selected_date,
        "cantine_id": secteur_id,
        "ai_payload": payload,
    }
    # Important: on force un id explicite avant tout autoflush pour rester robuste
    # même quand le schéma historique sqlite n'a pas d'autoincrement natif sur BIGINT.
    entity_kwargs["id"] = await _next_id(db, CsvImport)

    forced_id = int(entity_kwargs["id"])
    await db.execute(insert(CsvImport).values(**entity_kwargs))
    await _upsert_menus_from_rows(db, rows, current_user.id)
    await db.flush()

    entity = await db.get(CsvImport, forced_id)
    if entity is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "IMPORT_PERSIST_FAILED", "message": "L'import CSV n'a pas pu être persisté."},
        )

    return CsvImportResponse(
        id=entity.id,
        importedAt=entity.imported_at.isoformat(),
        sourceFileName=entity.file_name,
        rowCount=entity.row_count,
        source=CsvImportSource(date=entity.selected_date, cantineId=entity.cantine_id),
        payload=entity.ai_payload,
    )


@router.get("/csv-imports/latest", response_model=CsvImportResponse)
async def latest_import(
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(require_role("admin", "predictor"))],
) -> CsvImportResponse:
    q = select(CsvImport).order_by(desc(CsvImport.imported_at)).limit(1)
    entity = (await db.execute(q)).scalars().first()
    if entity is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "NO_IMPORT", "message": "Aucun import CSV n'a été trouvé."},
        )

    return CsvImportResponse(
        id=entity.id,
        importedAt=entity.imported_at.isoformat(),
        sourceFileName=entity.file_name,
        rowCount=entity.row_count,
        source=CsvImportSource(date=entity.selected_date, cantineId=entity.cantine_id),
        payload=entity.ai_payload,
    )


@router.get("/csv-imports", response_model=CsvImportListResponse)
async def list_imports(
    db: Annotated[AsyncSession, Depends(get_db)],
    _current_user: Annotated[User, Depends(require_role("admin"))],
    limit: int = 10,
) -> CsvImportListResponse:
    safe_limit = max(1, min(int(limit), 50))
    q = select(CsvImport).order_by(desc(CsvImport.imported_at)).limit(safe_limit)
    entities = (await db.execute(q)).scalars().all()
    return CsvImportListResponse(
        items=[
            CsvImportListItem(
                id=e.id,
                importedAt=e.imported_at.isoformat(),
                sourceFileName=e.file_name,
                rowCount=e.row_count,
            )
            for e in entities
        ]
    )

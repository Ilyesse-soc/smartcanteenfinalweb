from __future__ import annotations

import json

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "SmartCanteen API"
    app_version: str = "0.1.0"
    api_prefix: str = "/api/v1"

    database_url: str = Field(
        # Par défaut on utilise SQLite pour permettre un run local sans Docker.
        # En environnement Docker/Prod, surcharger via DATABASE_URL.
        default="sqlite:///./smartcanteen_ai.db",
        alias="DATABASE_URL",
    )

    cors_origins: str = Field(
        default="http://localhost:3000",
        alias="CORS_ORIGINS",
        description="Origines CORS autorisées (JSON array ou liste séparée par des virgules).",
    )

    claude_api_key: str = Field(
        default="",
        alias="CLAUDE_API_KEY",
        description="Clé API Claude pour le chatbot intelligent Melissa.",
    )

    openai_api_key: str = Field(
        default="",
        alias="OPENAI_API_KEY",
        description="Clé API OpenAI pour le chatbot intelligent Melissa.",
    )

    openai_model: str = Field(
        default="gpt-4o-mini",
        alias="OPENAI_MODEL",
        description="Modèle OpenAI utilisé par Melissa.",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        raw = (self.cors_origins or "").strip()
        if not raw:
            return []
        if raw.startswith("["):
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return [str(x).strip() for x in parsed if str(x).strip()]
            except json.JSONDecodeError:
                pass
        return [part.strip() for part in raw.split(",") if part.strip()]

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()

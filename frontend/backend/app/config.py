"""
app/config.py — Pydantic Settings from .env
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # Database
    database_url: str = "mysql+aiomysql://root:root@localhost:3306/smartcanteen"

    # JWT
    secret_key: str = "changeme_generate_with_openssl_rand_hex_32"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30

    # Email (Resend) — smtp_enabled=False : invitations créent le compte sans envoi d’email
    smtp_enabled: bool = False
    resend_api_key: str = "re_xxxx"
    from_email: str = "noreply@company.com"

    # App
    app_name: str = "SmartCanteen"
    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000,http://localhost:3001"

    # AI backend (used to auto-predict when a menu is saved)
    ai_api_url: str = "http://localhost:8001/api/v1"

    # Canteen location for Open-Meteo weather (defaults: Paris area)
    canteen_lat: float = 48.7739
    canteen_lon: float = 2.0050

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

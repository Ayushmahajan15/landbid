from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    # The refresh cookie is only sent over HTTPS when this is true.
    # Keep false for local http://localhost, set COOKIE_SECURE=true in production.
    cookie_secure: bool = False

    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env")


settings = Settings()
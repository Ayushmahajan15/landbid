from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    access_token_minutes: int = 15

    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env")


settings = Settings()
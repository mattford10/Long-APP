from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./northstar.db"
    jwt_secret: str = Field(default="local-development-secret-change-before-deploy-please", min_length=32)
    jwt_expiry_minutes: int = 60
    cors_origins: str = "http://localhost:3000"
    yahoo_refresh_key: str = ""
    redis_url: str = ""

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

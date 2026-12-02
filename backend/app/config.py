from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables (or a .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Required — no default, so the app fails fast if it's missing.
    database_url: str

    # Dev only: fill an empty DB with demo data on startup, and enable
    # POST /api/dev/seed. Keep false in production.
    seed_demo_data: bool = False


settings = Settings()

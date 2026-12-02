from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables (or a .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Required — no default, so the app fails fast if it's missing.
    database_url: str

    # Dev only: fill an empty DB with demo data on startup, and enable
    # POST /api/dev/seed. Keep false in production.
    seed_demo_data: bool = False

    # Password given to every demo user (stored hashed). Required when seeding.
    demo_user_password: str | None = None

    @model_validator(mode="after")
    def demo_password_required_for_seeding(self):
        if self.seed_demo_data and not self.demo_user_password:
            raise ValueError("DEMO_USER_PASSWORD must be set when SEED_DEMO_DATA=true")
        return self


settings = Settings()

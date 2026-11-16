from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Scintila"
    VERSION: str = "0.1.0"
    API_V1_PREFIX: str = "/api/v1"

    # Server configuration
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True

    # Target proxy settings
    PROXY_PORT: int = 8080
    TARGET_WS_URL: str = "ws://localhost:3000"

    # Security & DoS Protection
    MAX_FRAME_SIZE: int = 16 * 1024 * 1024       # 16 MB max frame payload limit
    MAX_HANDSHAKE_SIZE: int = 64 * 1024          # 64 KB max HTTP upgrade header limit
    REDACT_SENSITIVE_DATA: bool = True           # Mask tokens, passwords, secrets in telemetry

    # Performance & Backpressure
    MAX_DELAY_QUEUE_SIZE: int = 500              # Max pending delayed frames before engaging TCP backpressure

    # Spooler & Frame Recording
    RECORD_ALL_SESSIONS: bool = True            # Global switch to record all sessions by default
    SPOOLER_BATCH_SIZE: int = 100                # Batch size for bulk frame DB commits
    SPOOLER_FLUSH_INTERVAL_MS: int = 250         # Max delay in ms before flushing pending frames
    SPOOLER_MAX_QUEUE_SIZE: int = 5000           # In-memory queue buffer capacity for frames

    # PostgreSQL Database Configuration
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/scintila"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_ECHO: bool = False

    # Redis Cache & Broker Configuration
    REDIS_URL: str = "redis://localhost:6379/0"

    # CORS Configuration
    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()

import os
from pathlib import Path
from cryptography.fernet import Fernet
from pydantic_settings import BaseSettings

# Define app directories
APP_DIR = Path.home() / ".github_automation_assistant"
APP_DIR.mkdir(exist_ok=True)

DB_PATH = APP_DIR / "data.db"
KEY_FILE = APP_DIR / "secret.key"

# Ensure encryption key exists
if not KEY_FILE.exists():
    key = Fernet.generate_key()
    KEY_FILE.write_bytes(key)
else:
    key = KEY_FILE.read_bytes()

cipher_suite = Fernet(key)

def encrypt_value(value: str) -> str:
    """Encrypt a string value."""
    if not value:
        return ""
    return cipher_suite.encrypt(value.encode()).decode()

def decrypt_value(encrypted_value: str) -> str:
    """Decrypt an encrypted string value."""
    if not encrypted_value:
        return ""
    try:
        return cipher_suite.decrypt(encrypted_value.encode()).decode()
    except Exception:
        # Fallback in case of decryption failure (e.g. key mismatch)
        return ""

class Settings(BaseSettings):
    app_name: str = "GitHub Automation Assistant"
    db_url: str = f"sqlite:///{DB_PATH}"
    debug: bool = True

    class Config:
        env_prefix = "GHA_"

settings = Settings()

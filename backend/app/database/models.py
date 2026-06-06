from datetime import datetime
from typing import Optional
from sqlmodel import Field, SQLModel
import json

class Settings(SQLModel, table=True):
    id: Optional[int] = Field(default=1, primary_key=True)
    github_username: Optional[str] = Field(default=None)
    github_token_encrypted: Optional[str] = Field(default=None)
    gemini_api_key_encrypted: Optional[str] = Field(default=None)
    llm_provider: str = Field(default="gemini")
    excluded_patterns: str = Field(
        default='["node_modules", "venv", ".git", "__pycache__", ".venv", "dist", "build", ".idea", ".vscode"]'
    )
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    def get_excluded_list(self) -> list[str]:
        try:
            return json.loads(self.excluded_patterns)
        except Exception:
            return ["node_modules", "venv", ".git", "__pycache__"]

class ScanHistory(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    project_name: str
    local_path: str
    repository_url: Optional[str] = Field(default=None)
    detected_languages: str = Field(default="[]")  # JSON string list
    status: str = Field(default="success")  # success, failed
    created_at: datetime = Field(default_factory=datetime.utcnow)

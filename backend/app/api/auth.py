from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from app.database.connection import get_session, get_active_settings
from app.database.models import Settings
from app.config import encrypt_value, decrypt_value
from app.services.github_client import GitHubClient
from pydantic import BaseModel
from datetime import datetime

router = APIRouter(prefix="/config", tags=["Configuration"])

class ConfigUpdate(BaseModel):
    github_token: str | None = None
    gemini_api_key: str | None = None
    llm_provider: str | None = "gemini"
    excluded_patterns: str | None = None

class ConfigStatusResponse(BaseModel):
    has_github_token: bool
    has_gemini_api_key: bool
    github_username: str | None
    llm_provider: str
    excluded_patterns: str

@router.get("", response_model=ConfigStatusResponse)
def get_config_status(db: Session = Depends(get_session)):
    settings_db = get_active_settings()
    return ConfigStatusResponse(
        has_github_token=bool(settings_db.github_token_encrypted),
        has_gemini_api_key=bool(settings_db.gemini_api_key_encrypted),
        github_username=settings_db.github_username,
        llm_provider=settings_db.llm_provider,
        excluded_patterns=settings_db.excluded_patterns
    )

@router.post("")
def update_config(payload: ConfigUpdate, db: Session = Depends(get_session)):
    settings_db = get_active_settings()
    
    if payload.github_token is not None:
        if payload.github_token == "":
            settings_db.github_token_encrypted = None
            settings_db.github_username = None
        else:
            settings_db.github_token_encrypted = encrypt_value(payload.github_token)
            # Fetch username automatically
            client = GitHubClient(settings_db.github_token_encrypted)
            auth_ok, username = client.is_authenticated()
            if auth_ok:
                settings_db.github_username = username
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST, 
                    detail=f"GitHub validation failed: {username}"
                )

    if payload.gemini_api_key is not None:
        if payload.gemini_api_key == "":
            settings_db.gemini_api_key_encrypted = None
        else:
            settings_db.gemini_api_key_encrypted = encrypt_value(payload.gemini_api_key)

    if payload.llm_provider is not None:
        settings_db.llm_provider = payload.llm_provider

    if payload.excluded_patterns is not None:
        settings_db.excluded_patterns = payload.excluded_patterns

    settings_db.updated_at = datetime.utcnow()
    db.add(settings_db)
    db.commit()
    db.refresh(settings_db)

    return {"status": "success", "message": "Configuration updated successfully"}

@router.post("/test-github")
def test_github_connection():
    settings_db = get_active_settings()
    if not settings_db.github_token_encrypted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="GitHub token is not configured."
        )
    
    client = GitHubClient(settings_db.github_token_encrypted)
    auth_ok, detail = client.is_authenticated()
    if not auth_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, 
            detail=f"Verification failed: {detail}"
        )
        
    profile = client.get_user_profile()
    return {"status": "success", "profile": profile}

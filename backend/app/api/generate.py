from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from typing import List, Dict, Any
from app.database.connection import get_active_settings
from app.services.ai_generator import AIGenerator

router = APIRouter(prefix="/generate", tags=["AI Generation"])

class GenerationRequest(BaseModel):
    project_name: str
    languages: List[str]
    technologies: List[str]
    file_tree: str

@router.post("")
def generate_documentation(payload: GenerationRequest):
    settings_db = get_active_settings()
    
    # Initialize generator with the encrypted Gemini key
    generator = AIGenerator(settings_db.gemini_api_key_encrypted)
    
    scan_results = {
        "project_name": payload.project_name,
        "languages": payload.languages,
        "technologies": payload.technologies,
        "file_tree": payload.file_tree
    }
    
    try:
        metadata = generator.generate_project_metadata(scan_results)
        
        # If API was not configured, indicate fallback was used
        metadata["ai_generated"] = generator.is_configured()
        
        return {
            "status": "success",
            "metadata": metadata
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"AI documentation generation failed: {str(e)}"
        )

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
import os
from app.services.scanner import ProjectScanner
from app.services.secret_scanner import SecretScanner
from app.database.connection import get_active_settings

router = APIRouter(prefix="/scan", tags=["Scanning"])

class ScanRequest(BaseModel):
    path: str

@router.post("")
def scan_project(payload: ScanRequest):
    path_str = payload.path.replace("\\", "/")
    if not os.path.exists(path_str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Target path '{payload.path}' does not exist on this machine."
        )
    if not os.path.isdir(path_str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Target path '{payload.path}' is a file, not a directory."
        )

    # Fetch global exclusions configuration
    settings_db = get_active_settings()
    exclusions = settings_db.get_excluded_list()

    try:
        # Walk and gather structural details
        scanner = ProjectScanner(path_str, excluded_patterns=exclusions)
        scan_data = scanner.scan()

        # Check for secrets and exposed credentials
        secret_scanner = SecretScanner(path_str, excluded_patterns=exclusions)
        security_findings = secret_scanner.scan()

        return {
            "status": "success",
            "data": {
                **scan_data,
                "local_absolute_path": path_str,
                "security_findings": security_findings,
                "has_warnings": len(security_findings) > 0
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to scan directory: {str(e)}"
        )

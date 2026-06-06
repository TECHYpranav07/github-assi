from fastapi import APIRouter, HTTPException, status, BackgroundTasks, Depends
from pydantic import BaseModel
import os
import uuid
import threading
from typing import Dict, Any, List
from sqlmodel import Session, select
from datetime import datetime
import json

from app.database.connection import get_session, get_active_settings
from app.database.models import ScanHistory
from app.services.git_manager import GitManager
from app.services.github_client import GitHubClient

router = APIRouter(prefix="/git", tags=["Git & GitHub operations"])

class PublishRequest(BaseModel):
    path: str
    repo_name: str
    is_private: bool = True
    readme_content: str
    gitignore_content: str
    commit_message: str
    project_description: str = ""
    languages: List[str] = []

# In-memory progress tracker for background tasks
task_progress: Dict[str, Dict[str, Any]] = {}
progress_lock = threading.Lock()

def update_task_state(task_id: str, step: str, status_str: str, log_msg: str, result: Any = None):
    with progress_lock:
        if task_id not in task_progress:
            task_progress[task_id] = {"steps": [], "status": "running", "result": None}
        
        task_progress[task_id]["steps"].append({
            "timestamp": datetime.utcnow().isoformat(),
            "step": step,
            "status": status_str,
            "log": log_msg
        })
        task_progress[task_id]["status"] = status_str
        if result is not None:
            task_progress[task_id]["result"] = result

def run_publish_workflow(
    task_id: str, 
    payload: PublishRequest, 
    github_token_encrypted: str,
    github_username: str
):
    path_str = payload.path.replace("\\", "/")
    
    try:
        # Step 1: Write README.md and .gitignore to the folder
        update_task_state(task_id, "write_files", "running", "Writing README.md and .gitignore to the filesystem...")
        
        readme_path = os.path.join(path_str, "README.md")
        gitignore_path = os.path.join(path_str, ".gitignore")
        
        try:
            with open(readme_path, "w", encoding="utf-8") as f:
                f.write(payload.readme_content)
            with open(gitignore_path, "w", encoding="utf-8") as f:
                f.write(payload.gitignore_content)
            update_task_state(task_id, "write_files", "success", "README.md and .gitignore created successfully.")
        except Exception as file_err:
            update_task_state(task_id, "write_files", "failed", f"Failed to write configuration files: {str(file_err)}")
            return

        # Step 2: Git Initialization
        update_task_state(task_id, "git_init", "running", "Initializing local Git repository...")
        git_mgr = GitManager(path_str)
        if not git_mgr.init_repo():
            update_task_state(task_id, "git_init", "failed", "Git initialization failed. Ensure Git is installed locally.")
            return
        update_task_state(task_id, "git_init", "success", "Initialized local Git repository.")

        # Step 3: Create GitHub Remote Repository
        update_task_state(task_id, "github_create", "running", f"Creating GitHub repository '{payload.repo_name}'...")
        gh_client = GitHubClient(github_token_encrypted)
        
        # Check if repo exists
        if gh_client.check_repo_exists(payload.repo_name):
            update_task_state(
                task_id, 
                "github_create", 
                "failed", 
                f"Repository '{payload.repo_name}' already exists on your GitHub account."
            )
            return
            
        repo_data = gh_client.create_repository(
            name=payload.repo_name,
            description=payload.project_description,
            private=payload.is_private
        )
        update_task_state(task_id, "github_create", "success", f"GitHub repository created: {repo_data['html_url']}")

        # Step 4: Configure Remote Origin
        update_task_state(task_id, "git_remote", "running", "Configuring remote origin URL...")
        remote_ok, remote_msg = git_mgr.configure_remote_origin(repo_data["clone_url"])
        if not remote_ok:
            update_task_state(task_id, "git_remote", "failed", f"Failed to set remote origin: {remote_msg}")
            return
        update_task_state(task_id, "git_remote", "success", "Configured remote origin URL.")

        # Step 5: Stage and Commit locally
        update_task_state(task_id, "git_commit", "running", f"Staging and committing files: '{payload.commit_message}'...")
        commit_ok, commit_msg = git_mgr.add_all_and_commit(payload.commit_message)
        if not commit_ok:
            update_task_state(task_id, "git_commit", "failed", f"Git commit failed: {commit_msg}")
            return
        update_task_state(task_id, "git_commit", "success", "Committed files to local repository.")

        # Step 6: Git Push
        update_task_state(task_id, "git_push", "running", "Pushing branch to GitHub remote...")
        push_ok, push_msg = git_mgr.push_to_remote(gh_client.token)
        if not push_ok:
            update_task_state(task_id, "git_push", "failed", f"Git push failed: {push_msg}")
            return
        update_task_state(task_id, "git_push", "success", "Pushed repository successfully.")

        # Step 7: Record session in database
        from app.database.connection import engine
        try:
            with Session(engine) as session:
                history = ScanHistory(
                    project_name=payload.repo_name,
                    local_path=path_str,
                    repository_url=repo_data["html_url"],
                    detected_languages=json.dumps(payload.languages),
                    status="success"
                )
                session.add(history)
                session.commit()
        except Exception as db_err:
            # Non-blocking log error
            logger.error(f"Failed to save scan history: {db_err}")

        # Final Success State
        update_task_state(
            task_id, 
            "complete", 
            "completed", 
            "Deployment pipeline succeeded!", 
            result={
                "repository_url": repo_data["html_url"],
                "project_name": payload.repo_name,
                "private": payload.is_private,
                "languages": payload.languages,
            }
        )

    except Exception as e:
        logger.error(f"Unexpected error in publish workflow: {e}")
        update_task_state(task_id, "error", "failed", f"Unexpected pipeline failure: {str(e)}")

@router.post("/publish")
def start_publish(
    payload: PublishRequest, 
    background_tasks: BackgroundTasks
):
    settings_db = get_active_settings()
    if not settings_db.github_token_encrypted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GitHub token is not configured. Connect GitHub in settings first."
        )

    task_id = str(uuid.uuid4())
    
    # Initialize state
    with progress_lock:
        task_progress[task_id] = {
            "steps": [],
            "status": "running",
            "result": None
        }

    # Start thread
    background_tasks.add_task(
        run_publish_workflow, 
        task_id, 
        payload, 
        settings_db.github_token_encrypted,
        settings_db.github_username
    )

    return {"status": "success", "task_id": task_id}

@router.get("/publish/status/{task_id}")
def get_publish_status(task_id: str):
    with progress_lock:
        if task_id not in task_progress:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Publish task ID not found."
            )
        return task_progress[task_id]

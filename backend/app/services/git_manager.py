import subprocess
from pathlib import Path
import logging
import git
from typing import Tuple

logger = logging.getLogger("rich")

class GitManager:
    def __init__(self, repo_path: str):
        self.repo_path = Path(repo_path)

    def is_git_repo(self) -> bool:
        """Check if target folder has a .git repository folder."""
        return (self.repo_path / ".git").exists()

    def init_repo(self) -> bool:
        """Run git init in the target path."""
        try:
            if not self.is_git_repo():
                git.Repo.init(self.repo_path)
                logger.info(f"Initialized git repo in {self.repo_path}")
            return True
        except Exception as e:
            logger.error(f"GitPython init error, trying subprocess fallback: {e}")
            try:
                subprocess.run(["git", "init"], cwd=str(self.repo_path), check=True, capture_output=True)
                return True
            except Exception as se:
                logger.error(f"Subprocess git init failed: {se}")
                return False

    def add_all_and_commit(self, commit_message: str) -> Tuple[bool, str]:
        """Stage all files and commit them locally."""
        try:
            repo = git.Repo(self.repo_path)
            
            # Write a default config if it doesn't exist to prevent commit error
            # when running on a fresh environment
            with repo.config_writer() as cw:
                if not cw.has_option("user", "name"):
                    cw.set_value("user", "name", "GHAssistant User")
                if not cw.has_option("user", "email"):
                    cw.set_value("user", "email", "user@ghassistant.local")
            
            repo.git.add(A=True)
            commit = repo.index.commit(commit_message)
            logger.info(f"Created commit locally: {commit.hexsha[:7]}")
            return True, f"Created commit {commit.hexsha[:7]}"
        except Exception as e:
            logger.error(f"GitPython commit failed: {e}. Trying subprocess fallback.")
            try:
                # Force dummy user config for subprocess too if missing
                subprocess.run(["git", "config", "user.name", "GHAssistant User"], cwd=str(self.repo_path))
                subprocess.run(["git", "config", "user.email", "user@ghassistant.local"], cwd=str(self.repo_path))
                
                subprocess.run(["git", "add", "."], cwd=str(self.repo_path), check=True)
                res = subprocess.run(["git", "commit", "-m", commit_message], cwd=str(self.repo_path), check=True, capture_output=True, text=True)
                return True, res.stdout
            except Exception as se:
                logger.error(f"Subprocess commit failed: {se}")
                return False, str(se)

    def configure_remote_origin(self, remote_url: str) -> Tuple[bool, str]:
        """Configure remote origin URL."""
        try:
            repo = git.Repo(self.repo_path)
            try:
                # If remote exists, update it
                origin = repo.remote("origin")
                origin.set_url(remote_url)
                logger.info(f"Updated remote origin to {remote_url}")
            except ValueError:
                # Remote does not exist, add it
                repo.create_remote("origin", remote_url)
                logger.info(f"Added remote origin {remote_url}")
            return True, "Remote configured successfully"
        except Exception as e:
            logger.error(f"GitPython remote configuration error, trying subprocess fallback: {e}")
            try:
                # Try deleting and re-adding
                subprocess.run(["git", "remote", "remove", "origin"], cwd=str(self.repo_path), capture_output=True)
                subprocess.run(["git", "remote", "add", "origin", remote_url], cwd=str(self.repo_path), check=True)
                return True, "Remote configured successfully via subprocess"
            except Exception as se:
                logger.error(f"Subprocess remote configuration failed: {se}")
                return False, str(se)

    def rename_branch_to_main(self) -> bool:
        """Rename current active branch to main."""
        try:
            repo = git.Repo(self.repo_path)
            repo.git.branch("-M", "main")
            return True
        except Exception as e:
            logger.warning(f"GitPython branch rename failed: {e}. Trying subprocess.")
            try:
                subprocess.run(["git", "branch", "-M", "main"], cwd=str(self.repo_path), check=True)
                return True
            except Exception:
                return False

    def push_to_remote(self, token: str) -> Tuple[bool, str]:
        """Push main branch to GitHub using authenticating URL."""
        try:
            repo = git.Repo(self.repo_path)
            origin = repo.remote("origin")
            
            # Inject token in remote URL for authentication
            url = origin.url
            authenticated_url = url
            if "github.com" in url and not url.startswith("git@"):
                # E.g. https://github.com/username/repo.git -> https://token@github.com/username/repo.git
                if "https://" in url:
                    authenticated_url = url.replace("https://", f"https://oauth2:{token}@")
                elif "http://" in url:
                    authenticated_url = url.replace("http://", f"http://oauth2:{token}@")

            logger.info("Pushing to main branch...")
            # Temporarily configure authenticated URL to push
            original_url = url
            origin.set_url(authenticated_url)
            
            try:
                # Make sure the current branch is renamed to main first
                self.rename_branch_to_main()
                # Push
                repo.git.push("-u", "origin", "main", force=True)
                success = True
                msg = "Successfully pushed code to GitHub main branch."
            except Exception as push_err:
                logger.error(f"Push failed: {push_err}. Trying master branch push.")
                try:
                    repo.git.push("-u", "origin", "master", force=True)
                    success = True
                    msg = "Successfully pushed code to GitHub master branch."
                except Exception as master_push_err:
                    success = False
                    msg = f"Failed pushing to main/master: {str(push_err)} / {str(master_push_err)}"
            finally:
                # Revert remote URL back to original to avoid persisting token
                origin.set_url(original_url)
                
            return success, msg
            
        except Exception as e:
            logger.error(f"Git push failed: {e}")
            return False, f"Git push failed: {str(e)}"

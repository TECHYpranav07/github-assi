from github import Github, GithubException
from app.config import decrypt_value
import logging
from typing import Dict, Any, Tuple

logger = logging.getLogger("rich")

class GitHubClient:
    def __init__(self, token_encrypted: str):
        self.token = decrypt_value(token_encrypted)
        self.github = Github(self.token) if self.token else None

    def is_authenticated(self) -> Tuple[bool, str]:
        """Validate if the token is valid by making a simple user profile call."""
        if not self.github:
            return False, "GitHub Client has not been configured with a token."
        try:
            user = self.github.get_user()
            return True, user.login
        except GithubException as ge:
            logger.error(f"GitHub Auth Error: {ge.status} - {ge.data.get('message')}")
            return False, f"Auth failed: {ge.data.get('message', 'Invalid token')}"
        except Exception as e:
            logger.error(f"GitHub connection error: {e}")
            return False, f"Connection failed: {str(e)}"

    def get_user_profile(self) -> Dict[str, Any]:
        """Fetch basic user details and statistics."""
        if not self.github:
            raise ValueError("GitHub Client is not configured.")
        user = self.github.get_user()
        return {
            "username": user.login,
            "name": user.name or user.login,
            "avatar_url": user.avatar_url,
            "html_url": user.html_url,
            "public_repos": user.public_repos,
            "total_private_repos": user.total_private_repos,
            "followers": user.followers,
        }

    def check_repo_exists(self, repo_name: str) -> bool:
        """Check if a repository with this name already exists for the user."""
        if not self.github:
            raise ValueError("GitHub Client is not configured.")
        try:
            user = self.github.get_user()
            user.get_repo(repo_name)
            return True
        except GithubException as ge:
            if ge.status == 404:
                return False
            # If there's an API error, raise it
            raise ge

    def create_repository(self, name: str, description: str = "", private: bool = True) -> Dict[str, Any]:
        """Create a new repository on GitHub."""
        if not self.github:
            raise ValueError("GitHub Client is not configured.")
        
        user = self.github.get_user()
        try:
            repo = user.create_repo(
                name=name,
                description=description,
                private=private,
                has_issues=True,
                has_wiki=False,
                has_downloads=False
            )
            return {
                "name": repo.name,
                "full_name": repo.full_name,
                "html_url": repo.html_url,
                "clone_url": repo.clone_url,
                "ssh_url": repo.ssh_url,
                "private": repo.private,
            }
        except GithubException as ge:
            logger.error(f"Repository creation failed: {ge.status} - {ge.data.get('message')}")
            raise ValueError(f"Failed to create repository: {ge.data.get('message', 'Unknown API error')}")

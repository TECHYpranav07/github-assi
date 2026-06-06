import json
import logging
from typing import Dict, Any, List
import google.generativeai as genai
from app.config import decrypt_value

logger = logging.getLogger("rich")

class AIGenerator:
    def __init__(self, api_key_encrypted: str):
        self.api_key = decrypt_value(api_key_encrypted)
        if self.api_key:
            genai.configure(api_key=self.api_key)
        else:
            logger.warning("AIGenerator initialized without a valid API key.")

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def generate_project_metadata(self, scan_results: Dict[str, Any]) -> Dict[str, Any]:
        """Generate repository name, commit message, README, gitignore, and career highlights."""
        if not self.is_configured():
            # Fallback if no API key is set
            return self.get_fallback_metadata(scan_results)

        prompt = f"""
You are a senior developer and technical writer. You need to analyze the following static project analysis report and generate standard repository files and metadata.

PROJECT DATA:
- Project Name: {scan_results.get('project_name')}
- Languages Used: {', '.join(scan_results.get('languages', []))}
- Technologies/Frameworks Detected: {', '.join(scan_results.get('technologies', []))}
- Directory Structure:
```
{scan_results.get('file_tree')}
```

Your task is to generate:
1. Suggested GitHub Repository Name (lowercase, URL-friendly, e.g. "my-project-api").
2. Suggested Initial Git Commit Message (following Conventional Commits e.g. "feat: initial commit - setup React and Express").
3. A complete, professional, comprehensive README.md file in Markdown format. The README must include:
   - Project Title
   - Description (a detailed overview of what the project does)
   - Key Features (bulleted list of functionalities)
   - Tech Stack (specifying languages, frameworks, databases, tools)
   - Installation (detailed steps to setup locally, e.g., git clone, dependencies, environment setup)
   - Usage (commands or code snippets showing how to run/use the project)
   - Directory Structure (show the folder layout)
   - Future Roadmap (ideas for features, scalability, or polishing)
   - License (default to MIT)
4. A customized .gitignore file standard for this technology stack. Do not duplicate entries.
5. A 2-line Portfolio Description that highlights the technical complexity of the project.
6. Exactly 3 professional Resume Bullet Points describing the technical achievements of building this project, using action verbs and detailing impact (e.g. "Implemented a local filesystem static analyzer reducing scanning time...").

You must return a valid JSON object matching the following structure:
{{
  "suggested_repo_name": "string",
  "suggested_commit_message": "string",
  "readme": "string",
  "gitignore": "string",
  "portfolio_description": "string",
  "resume_bullet_points": ["string", "string", "string"]
}}
"""

        try:
            # Using the fast, highly capable gemini-1.5-flash model
            model = genai.GenerativeModel('gemini-1.5-flash')
            response = model.generate_content(
                prompt,
                generation_config={"response_mime_type": "application/json"}
            )
            
            result = json.loads(response.text)
            return result
            
        except Exception as e:
            logger.error(f"Error calling Gemini API: {str(e)}")
            return self.get_fallback_metadata(scan_results)

    def get_fallback_metadata(self, scan_results: Dict[str, Any]) -> Dict[str, Any]:
        """Provide basic templates in case the LLM API is unavailable or unconfigured."""
        name = scan_results.get("project_name", "my-project").lower().replace(" ", "-").replace("_", "-")
        languages = scan_results.get("languages", [])
        techs = scan_results.get("technologies", [])
        
        readme = f"""# {scan_results.get('project_name', 'My Project')}

A new project built with {', '.join(languages)}.

## Features
- Core project files scaffolding.
- Automated repository configuration.

## Tech Stack
- **Languages**: {', '.join(languages)}
- **Technologies**: {', '.join(techs)}

## Installation
```bash
# Clone the repository
git clone <repository-url>

# Navigate to the folder
cd {name}
```

## Usage
Provide instructions on how to run or test the project here.

## License
[MIT](LICENSE)
"""
        # Generate a generic .gitignore based on common markers
        gitignore_lines = [
            "# User-specific configurations",
            ".DS_Store",
            "Thumbs.db",
            "*.log",
            "*.tmp",
            "",
            "# Build / IDE outputs",
            ".vscode/",
            ".idea/",
            "build/",
            "dist/",
        ]
        if "Python" in languages:
            gitignore_lines.extend(["", "# Python", "__pycache__/", "*.pyc", "venv/", ".venv/", "env/"])
        if "JavaScript" in languages or "TypeScript" in languages or "Node.js Project" in techs:
            gitignore_lines.extend(["", "# Node.js", "node_modules/", "npm-debug.log*"])
            
        gitignore = "\n".join(gitignore_lines)

        return {
            "suggested_repo_name": name,
            "suggested_commit_message": f"feat: initial commit for {name}",
            "readme": readme,
            "gitignore": gitignore,
            "portfolio_description": f"A project built with {', '.join(languages)} showcasing clean architecture and repository management.",
            "resume_bullet_points": [
                f"Developed a software repository utilizing {', '.join(languages[:2])}.",
                "Configured repository pipeline environments including standard git and documentation assets.",
                "Optimized application file structure to scale development modules."
            ]
        }

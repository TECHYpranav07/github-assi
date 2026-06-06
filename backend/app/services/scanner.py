import os
from pathlib import Path
from typing import Dict, Any, List

# Extension maps to identify programming languages
EXTENSION_MAP = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript (React)",
    ".ts": "TypeScript",
    ".tsx": "TypeScript (React)",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".cs": "C#",
    ".cpp": "C++",
    ".cc": "C++",
    ".c": "C",
    ".h": "C/C++",
    ".rb": "Ruby",
    ".php": "PHP",
    ".html": "HTML",
    ".css": "CSS",
    ".sh": "Shell Script",
    ".swift": "Swift",
    ".kt": "Kotlin",
    ".scala": "Scala",
    ".pl": "Perl",
    ".sql": "SQL",
}

# Framework and technology markers
TECH_MARKERS = {
    "package.json": "Node.js Project",
    "requirements.txt": "Python Pip Project",
    "pyproject.toml": "Python Poetry/Flit Project",
    "Pipfile": "Python Pipenv Project",
    "cargo.toml": "Rust Cargo Project",
    "go.mod": "Go Module",
    "pom.xml": "Java Maven Project",
    "build.gradle": "Java Gradle Project",
    "gemfile": "Ruby Bundler Project",
    "composer.json": "PHP Composer Project",
    "makefile": "Make Build System",
    "dockerfile": "Docker Containerization",
    "docker-compose.yml": "Docker Compose",
}

class ProjectScanner:
    def __init__(self, target_path: str, excluded_patterns: List[str] = None):
        self.target_path = Path(target_path)
        self.excluded_patterns = excluded_patterns or ["node_modules", "venv", ".git", "__pycache__", "dist", "build"]

    def is_excluded(self, path: Path) -> bool:
        """Check if a path should be skipped."""
        parts = path.parts
        for pattern in self.excluded_patterns:
            if pattern in parts:
                return True
        return False

    def scan(self) -> Dict[str, Any]:
        """Perform static project analysis."""
        if not self.target_path.exists() or not self.target_path.is_dir():
            raise ValueError(f"Directory '{self.target_path}' does not exist or is not a directory.")

        project_name = self.target_path.name
        detected_languages: Dict[str, int] = {}
        detected_technologies: List[str] = []
        has_git = (self.target_path / ".git").exists()
        has_gitignore = (self.target_path / ".gitignore").exists()
        has_readme = any((self.target_path / f).exists() for f in ["README.md", "readme.md", "README.txt"])

        file_tree = self.generate_file_tree(self.target_path, max_depth=2)

        # Walk filesystem
        for root, dirs, files in os.walk(self.target_path):
            current_dir_path = Path(root)
            if self.is_excluded(current_dir_path):
                continue

            # Detect frameworks and package managers based on filenames
            for file in files:
                file_lower = file.lower()
                if file_lower in TECH_MARKERS:
                    detected_technologies.append(TECH_MARKERS[file_lower])

                # Scan file extension
                file_path = current_dir_path / file
                ext = file_path.suffix.lower()
                if ext in EXTENSION_MAP:
                    lang = EXTENSION_MAP[ext]
                    detected_languages[lang] = detected_languages.get(lang, 0) + file_path.stat().st_size

        # Normalize and sort language metrics by cumulative file size
        total_size = sum(detected_languages.values())
        sorted_languages = sorted(detected_languages.items(), key=lambda x: x[1], reverse=True)
        languages_list = [lang[0] for lang in sorted_languages]

        # Extract specific frameworks based on project signature files
        frameworks = self.detect_frameworks()
        detected_technologies.extend(frameworks)
        # Unique list
        detected_technologies = list(set(detected_technologies))

        return {
            "project_name": project_name,
            "languages": languages_list,
            "technologies": detected_technologies,
            "has_git": has_git,
            "has_gitignore": has_gitignore,
            "has_readme": has_readme,
            "file_tree": file_tree,
        }

    def detect_frameworks(self) -> List[str]:
        """Deep checks for frameworks within setup/config files."""
        frameworks = []
        
        # Node.js frameworks check
        pkg_json = self.target_path / "package.json"
        if pkg_json.exists():
            try:
                import json
                with open(pkg_json, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    deps = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
                    
                    framework_map = {
                        "react": "React",
                        "vue": "Vue",
                        "svelte": "Svelte",
                        "next": "Next.js",
                        "nuxt": "Nuxt.js",
                        "express": "Express",
                        "nest": "NestJS",
                        "angular": "Angular",
                        "tailwindcss": "TailwindCSS",
                        "vite": "Vite",
                    }
                    for key, val in framework_map.items():
                        if any(key in dep for dep in deps):
                            frameworks.append(val)
            except Exception:
                pass

        # Python framework check
        req_txt = self.target_path / "requirements.txt"
        if req_txt.exists():
            try:
                with open(req_txt, 'r', encoding='utf-8') as f:
                    content = f.read().lower()
                    if "django" in content:
                        frameworks.append("Django")
                    if "flask" in content:
                        frameworks.append("Flask")
                    if "fastapi" in content:
                        frameworks.append("FastAPI")
            except Exception:
                pass

        return frameworks

    def generate_file_tree(self, current_dir: Path, current_depth: int = 1, max_depth: int = 2) -> str:
        """Generate a text-based visual folder tree representation."""
        if current_depth > max_depth:
            return ""

        tree_lines = []
        try:
            items = sorted(list(current_dir.iterdir()), key=lambda x: (not x.is_dir(), x.name.lower()))
            for item in items:
                if self.is_excluded(item):
                    continue
                
                indent = "  " * (current_depth - 1)
                prefix = "├── " if item.is_dir() else "└── "
                tree_lines.append(f"{indent}{prefix}{item.name}/" if item.is_dir() else f"{indent}{prefix}{item.name}")
                
                if item.is_dir():
                    subtree = self.generate_file_tree(item, current_depth + 1, max_depth)
                    if subtree:
                        tree_lines.append(subtree)
        except Exception:
            pass
            
        return "\n".join(tree_lines)

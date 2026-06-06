import os
import re
from pathlib import Path
from typing import List, Dict, Any

# Common regex patterns to detect API keys and secrets
SECRET_PATTERNS = {
    "Generic API Key": re.compile(
        r'(?i)(api[-_]?key|secret[-_]?key|auth[-_]?token|access[-_]?token|private[-_]?key|passwd|password)\s*[:=]\s*["\']([a-zA-Z0-9_\-\.\~]{16,80})["\']'
    ),
    "AWS Access Key ID": re.compile(r'([^A-Z0-9]|^)(AKIA[0-9A-Z]{16})([^A-Z0-9]|$)'),
    "AWS Secret Access Key": re.compile(r'([^a-zA-Z0-9+/]|^)([a-zA-Z0-9+/]{40})([^a-zA-Z0-9+/]|$)'),
    "GitHub Personal Access Token": re.compile(r'gh[opr]_[a-zA-Z0-9]{36,255}'),
    "Slack Webhook URL": re.compile(r'https://hooks\.slack\.com/services/T[a-zA-Z0-9_]+/B[a-zA-Z0-9_]+/[a-zA-Z0-9_]+'),
    "Google API Key": re.compile(r'AIza[0-9A-Za-z-_]{35}'),
    "Stripe Secret Key": re.compile(r'sk_live_[0-9a-zA-Z]{24}'),
}

# High-risk sensitive file extensions or names
SENSITIVE_FILENAMES = {
    ".env": "Environment configuration file (typically contains plain-text credentials)",
    ".env.local": "Local environment configuration file",
    ".env.development": "Development environment configuration file",
    ".pem": "PEM private certificate key file",
    ".pkcs12": "PKCS#12 certificate file",
    ".pfx": "PFX certificate file",
    ".key": "Private key file",
    "id_rsa": "SSH private key",
    "id_dsa": "SSH private key",
    "id_ecdsa": "SSH private key",
    "id_ed25519": "SSH private key",
}

class SecretScanner:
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

    def scan(self) -> List[Dict[str, Any]]:
        """Scan target folder for exposed credentials and dangerous files."""
        findings = []

        if not self.target_path.exists():
            return findings

        # Walk folder structure
        for root, dirs, files in os.walk(self.target_path):
            current_dir_path = Path(root)
            if self.is_excluded(current_dir_path):
                continue

            for file in files:
                file_path = current_dir_path / file
                rel_path = file_path.relative_to(self.target_path)

                # 1. Check for sensitive filenames/extensions
                # Match suffix or exact match for nameless files (like .env)
                name_match = file.lower()
                suffix_match = file_path.suffix.lower()

                if name_match in SENSITIVE_FILENAMES:
                    findings.append({
                        "file": str(rel_path),
                        "type": "Dangerous File Detected",
                        "line": 0,
                        "description": SENSITIVE_FILENAMES[name_match],
                        "evidence": f"File '{file}' was found in the workspace."
                    })
                    continue
                elif suffix_match in SENSITIVE_FILENAMES:
                    findings.append({
                        "file": str(rel_path),
                        "type": "Dangerous File Extension Detected",
                        "line": 0,
                        "description": SENSITIVE_FILENAMES[suffix_match],
                        "evidence": f"File with extension '{suffix_match}' was found."
                    })
                    continue

                # Skip binaries for content scanning
                if self.is_binary(file_path):
                    continue

                # 2. Content scan for secrets
                try:
                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                        for line_num, line_content in enumerate(f, 1):
                            # Scan line against regexes
                            for name, pattern in SECRET_PATTERNS.items():
                                match = pattern.search(line_content)
                                if match:
                                    # Redact secret for safety
                                    full_match = match.group(0)
                                    redacted = full_match[:len(full_match)//4] + "..." + full_match[-len(full_match)//4:]
                                    
                                    findings.append({
                                        "file": str(rel_path),
                                        "type": "Secret Found",
                                        "line": line_num,
                                        "description": f"Potential {name}",
                                        "evidence": redacted.strip()
                                    })
                except Exception:
                    # Fail silently for unreadable text files
                    pass

        return findings

    @staticmethod
    def is_binary(file_path: Path) -> bool:
        """Simple heuristic to detect binary files."""
        # Common binary file extensions
        binary_extensions = {
            ".png", ".jpg", ".jpeg", ".gif", ".ico", ".pdf", ".zip", ".tar", ".gz", 
            ".mp3", ".mp4", ".exe", ".dll", ".so", ".bin", ".woff", ".woff2", ".ttf",
            ".eot", ".db", ".sqlite", ".pyc", ".o", ".class", ".jar"
        }
        if file_path.suffix.lower() in binary_extensions:
            return True

        # Fallback inspection of the first few blocks
        try:
            with open(file_path, "rb") as f:
                chunk = f.read(1024)
                if b"\x00" in chunk:
                    return True
        except Exception:
            return True

        return False

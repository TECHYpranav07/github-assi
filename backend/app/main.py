from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session, select
import logging

from app.database.connection import create_db_and_tables, get_session
from app.database.models import ScanHistory
from app.api import auth, scan, generate, git

# Configure rich logs or basic logs
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("rich")

app = FastAPI(
    title="GitHub Automation Assistant API",
    description="Backend services for local repository auditing, AI documentation generation, and GitHub automation.",
    version="1.0.0"
)

# Enable CORS for React/Vite development server (default port 5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def on_startup():
    logger.info("Initializing database schemas...")
    create_db_and_tables()
    logger.info("Application started successfully.")

# Include sub-routers
app.include_router(auth.router, prefix="/api")
app.include_router(scan.router, prefix="/api")
app.include_router(generate.router, prefix="/api")
app.include_router(git.router, prefix="/api")

@app.get("/api")
def root():
    return {
        "app": "GitHub Automation Assistant",
        "status": "online",
        "version": "1.0.0"
    }

@app.get("/api/history")
def get_history(db: Session = Depends(get_session)):
    """Fetch history of repositories pushed through the application."""
    statement = select(ScanHistory).order_by(ScanHistory.created_at.desc())
    history = db.exec(statement).all()
    return {"status": "success", "history": history}

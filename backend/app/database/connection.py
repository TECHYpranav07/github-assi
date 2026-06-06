from sqlmodel import SQLModel, create_engine, Session, select
from app.config import settings
from app.database.models import Settings
from datetime import datetime

# Echo SQL statements in debug mode
engine = create_engine(
    settings.db_url, 
    connect_args={"check_same_thread": False}, 
    echo=settings.debug
)

def create_db_and_tables():
    """Create all tables defined in SQLModel schemas."""
    SQLModel.metadata.create_all(engine)
    # Ensure at least one default settings record exists
    with Session(engine) as session:
        statement = select(Settings).where(Settings.id == 1)
        db_settings = session.exec(statement).first()
        if not db_settings:
            default_settings = Settings(id=1)
            session.add(default_settings)
            session.commit()

def get_session():
    """Dependency for API endpoints to retrieve a DB session."""
    with Session(engine) as session:
        yield session

def get_active_settings() -> Settings:
    """Retrieve the global settings object."""
    with Session(engine) as session:
        statement = select(Settings).where(Settings.id == 1)
        db_settings = session.exec(statement).first()
        if not db_settings:
            db_settings = Settings(id=1)
            session.add(db_settings)
            session.commit()
            session.refresh(db_settings)
        return db_settings

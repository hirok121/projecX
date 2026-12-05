from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import (
    auth,
    users,
    aiassistant,
    disease,
    classifier,
    notification,
    diagnosis,
    blog,
    logs,
    files,
)
from app.core.config import settings
from app.core.logging import app_logger
from app.middleware.logging import LoggingMiddleware
from app.db.connection import init_db

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables are created when the server starts, not when the module is imported,
    # so importing the app (tests, tools) never touches the database.
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    description=settings.app_description,
    version=settings.app_version,
    lifespan=lifespan,
)

# Add logging middleware
app.add_middleware(LoggingMiddleware)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        settings.frontend_url,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(aiassistant.router)
app.include_router(disease.router)
app.include_router(classifier.router)
app.include_router(diagnosis.router)
app.include_router(notification.router)
app.include_router(blog.router)
app.include_router(logs.router)
app.include_router(files.router)


@app.get("/")
def read_root():
    """Root endpoint."""
    app_logger.info("Root endpoint accessed")
    return {"message": "The DeepMed Backend server is running!"}


@app.get("/health")
def health_check():
    """Health check endpoint."""
    return {"status": "healthy"}


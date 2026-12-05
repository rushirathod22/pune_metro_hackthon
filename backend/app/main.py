from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.routes import assistant, calling_agent, crowd, data_routes, disruption, journey, recover, ride_pool, transit_lens

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="MetroMind — Adaptive Urban Transit Intelligence API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    first_msg = errors[0].get("msg", "Invalid request input.") if errors else "Invalid request input."
    return JSONResponse(
        status_code=422,
        content={"detail": f"Please check your input: {first_msg}"},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "We couldn't process your request right now. Please try again."},
    )


API_PREFIX = "/api/v1"


@app.get(f"{API_PREFIX}/health", tags=["Health"])
def health_check() -> dict:
    key = settings.gemini_api_key.strip()
    gemini_configured = bool(key and key != "your_gemini_api_key_here")
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "gemini_configured": gemini_configured,
    }


app.include_router(journey.router, prefix=API_PREFIX)
app.include_router(disruption.router, prefix=API_PREFIX)
app.include_router(transit_lens.router, prefix=API_PREFIX)
app.include_router(crowd.router, prefix=API_PREFIX)
app.include_router(ride_pool.router, prefix=API_PREFIX)
app.include_router(assistant.router, prefix=API_PREFIX)
app.include_router(data_routes.router, prefix=API_PREFIX)
app.include_router(calling_agent.router, prefix=API_PREFIX)
app.include_router(recover.passenger_router, prefix="/api")
app.include_router(recover.staff_router, prefix="/api")
app.include_router(recover.admin_router, prefix="/api")

# Serve built React frontend in production / Cloud Run single-service container
_DIST_CANDIDATES = [
    Path(__file__).resolve().parents[1] / "frontend_dist",
    Path(__file__).resolve().parents[2] / "frontend_dist",
]
FRONTEND_DIST = next((p for p in _DIST_CANDIDATES if p.exists()), _DIST_CANDIDATES[0])
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")

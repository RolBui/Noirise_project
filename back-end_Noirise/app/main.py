from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.core.config import BACKEND_ROOT, settings
from app.db.session import SessionLocal, init_db
from app.seed import seed_demo_data


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, version="0.1.0")
    media_directory = BACKEND_ROOT / "media"
    media_directory.mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=media_directory), name="media")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router)

    @app.on_event("startup")
    def on_startup() -> None:
        init_db()
        with SessionLocal() as session:
            from app.seed import ensure_reference_units
            ensure_reference_units(session)
            session.commit()
        if settings.demo_seed_on_startup:
            with SessionLocal() as session:
                seed_demo_data(session)

    return app


app = create_app()

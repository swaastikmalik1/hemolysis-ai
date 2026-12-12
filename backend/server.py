import asyncio
import logging
import os
from contextlib import suppress
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from clerk_auth import clerk_router  # noqa: E402
from core.db import client, ensure_indexes  # noqa: E402
from routes import analytics, batch, datasets, predictions, recollect, reports, system  # noqa: E402
from services.model_registry import registry  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("hemoguard")

app = FastAPI(title="HemoGuard AI API", version="1.0.0")
app.include_router(clerk_router)
app.include_router(system.public)
for r in (system.router, predictions.router, batch.router, analytics.router, datasets.router, reports.router, recollect.router):
    app.include_router(r)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred."})


@app.on_event("startup")
async def startup():
    registry.start()
    app.state.index_task = asyncio.create_task(ensure_indexes())
    app.state.meta_task = asyncio.create_task(system.sync_metadata())


@app.on_event("shutdown")
async def shutdown():
    for t in (app.state.index_task, app.state.meta_task):
        t.cancel()
        with suppress(asyncio.CancelledError):
            await t
    client.close()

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

from core.auth import LOCAL_USER  # noqa: E402
from core.db import client, db, ensure_indexes  # noqa: E402
from routes import analytics, batch, datasets, predictions, quality, reports, system  # noqa: E402
from services.model_registry import registry  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("hemoguard")

app = FastAPI(title="Hemolysis Analysis API", version="1.0.0")
app.include_router(system.public)
for r in (system.router, predictions.router, batch.router, analytics.router, datasets.router, reports.router, quality.router):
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


async def adopt_legacy_records():
    for c in ("predictions", "batch_jobs", "quality_datasets", "review_notes"):
        await db[c].update_many({"user_id": {"$exists": True, "$ne": LOCAL_USER}}, {"$set": {"user_id": LOCAL_USER}})
    if not await db.quality_settings.find_one({"user_id": LOCAL_USER}):
        legacy = await db.quality_settings.find_one({}, sort=[("_id", -1)])
        if legacy:
            await db.quality_settings.delete_many({"_id": {"$ne": legacy["_id"]}})
            await db.quality_settings.update_one({"_id": legacy["_id"]}, {"$set": {"user_id": LOCAL_USER}})


@app.on_event("startup")
async def startup():
    await asyncio.wait_for(client.admin.command("ping"), timeout=10)
    registry.start()
    app.state.adopt_task = asyncio.create_task(adopt_legacy_records())
    app.state.index_task = asyncio.create_task(ensure_indexes())
    app.state.meta_task = asyncio.create_task(system.sync_metadata())


@app.on_event("shutdown")
async def shutdown():
    for t in (app.state.adopt_task, app.state.index_task, app.state.meta_task):
        t.cancel()
        with suppress(asyncio.CancelledError):
            await t
    client.close()

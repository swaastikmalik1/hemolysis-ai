import logging
import os

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

mongo_url = os.environ.get("MONGO_URL") or f"mongodb://127.0.0.1:{os.environ.get('MONGO_PORT', '27017')}"
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get("DB_NAME") or "hemolysis"]

INDEXES: dict[str, list[IndexModel]] = {
    "predictions": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
        IndexModel([("user_id", ASCENDING), ("model_type", ASCENDING)], name="user_model"),
        IndexModel([("batch_id", ASCENDING)], name="batch_id"),
    ],
    "batch_jobs": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "review_notes": [
        IndexModel([("prediction_id", ASCENDING), ("created_at", ASCENDING)], name="prediction_created"),
    ],
    "app_settings": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "model_metadata": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "dataset_metadata": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "quality_datasets": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "quality_settings": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)

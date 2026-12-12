import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from clerk_auth import require_user
from routes.system import check_type
from services import datasets

router = APIRouter(prefix="/api/datasets", dependencies=[Depends(require_user)])


def _parse_filters(filters: str | None) -> dict:
    if not filters:
        return {}
    try:
        data = json.loads(filters)
        return {str(k): str(v) for k, v in data.items()} if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        raise HTTPException(400, "filters must be a JSON object")


@router.get("")
async def list_datasets():
    return [await asyncio.to_thread(datasets.meta, k) for k in datasets.DATASETS]


@router.get("/{key}/profile")
async def dataset_profile(key: str):
    check_type(key)
    return await asyncio.to_thread(datasets.profile, key)


@router.get("/{key}/rows")
async def dataset_rows(key: str, page: int = Query(1, ge=1), page_size: int = Query(25, ge=5, le=200), search: str = "",
                       filters: str | None = None, include_sensitive: bool = False):
    check_type(key)
    return await asyncio.to_thread(datasets.page, key, page, page_size, search=search[:100],
                                   filters=_parse_filters(filters), include_sensitive=include_sensitive)


@router.get("/{key}/export")
async def dataset_export(key: str, search: str = "", filters: str | None = None, include_sensitive: bool = False):
    check_type(key)
    text = await asyncio.to_thread(datasets.export_csv, key, search=search[:100], filters=_parse_filters(filters),
                                   include_sensitive=include_sensitive)
    return Response(text, media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{key}_dataset_export.csv"'})

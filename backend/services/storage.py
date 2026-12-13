import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from core.config import BASE_DIR

APP_NAME = "hemoguard-ai"
STORAGE_DIR = Path(os.environ.get("UPLOAD_STORAGE_DIR") or BASE_DIR.parent / ".runtime" / "uploads").resolve()


def object_path(key: str) -> Path:
    path = (STORAGE_DIR / key).resolve()
    if Path(key).is_absolute() or not path.is_relative_to(STORAGE_DIR):
        raise ValueError("Invalid upload storage path")
    return path


def put_object(key: str, data: bytes) -> None:
    path = object_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        staged = Path(temp.name)
        try:
            temp.write(data)
            temp.close()
            staged.replace(path)
        finally:
            staged.unlink(missing_ok=True)


def get_object(key: str) -> bytes:
    return object_path(key).read_bytes()

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Isolated temporary database for the entire pytest session
_test_db_fd, _test_db_path = tempfile.mkstemp(suffix=".db")
os.close(_test_db_fd)
os.environ["DATABASE_URL"] = f"sqlite:///{_test_db_path}"
os.environ["LOGIN_RATE_LIMIT_PER_MIN"] = "200"

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c
    if os.path.exists(_test_db_path):
        os.remove(_test_db_path)

"""Shared pytest setup (LEAD). Makes `app` importable and exposes contract paths."""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
CONTRACTS = REPO / "contracts"
sys.path.insert(0, str(BACKEND))

"""Regenerate the endpoint table in docs/API_DOCUMENTATION.md from the live OpenAPI schema.

Usage (from backend/):  python scripts/generate_api_docs.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # make `app` importable

from app.main import app  # noqa: E402

WS_ROW = (
    '| `WS /api/ws/notifications` | Push channel. First message: `{"token": "<access token>"}`; '
    'the server then sends `{"type": "notification"}` whenever a notification is stored |'
)
START, END = "<!-- endpoints:start -->", "<!-- endpoints:end -->"
DOC = Path(__file__).resolve().parents[2] / "docs" / "API_DOCUMENTATION.md"
PUBLIC = {
    ("POST", "/api/auth/register"),
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/refresh"),
    ("GET", "/api/health"),
}


def build_table() -> str:
    spec = app.openapi()
    groups: dict[str, list[str]] = {}
    for path, methods in spec["paths"].items():
        for method, op in methods.items():
            tag = (op.get("tags") or ["Other"])[0]
            auth = "No" if (method.upper(), path) in PUBLIC else "Yes"
            summary = op.get("summary") or op.get("operationId", "")
            groups.setdefault(tag, []).append(f"| `{method.upper()}` | `{path}` | {summary} | {auth} |")
    lines = []
    for tag in sorted(groups):
        lines += [
            f"\n### {tag}\n",
            "| Method | Path | Summary | Auth |",
            "|---|---|---|---|",
            *sorted(groups[tag], key=lambda r: r.split("|")[2]),
        ]
    lines += [
        "\n### WebSocket\n",
        "| Path | Purpose |",
        "|---|---|",
        WS_ROW,
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    text = DOC.read_text(encoding="utf-8")
    head, rest = text.split(START, 1)
    _, tail = rest.split(END, 1)
    DOC.write_text(f"{head}{START}\n{build_table()}\n{END}{tail}", encoding="utf-8")
    print(f"Updated {DOC}")

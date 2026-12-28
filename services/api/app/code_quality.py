"""Deterministic, read-only source inspection for GitHub repositories.

This module reports transparent source metrics. It does not execute repository code
or claim to produce a definitive quality score.
"""
import ast
import base64
import re
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import current_user
from .database import get_db
from .github_integration import API, access_token, headers
from .models import GitHubConnection, Repository, User

router = APIRouter(prefix="/api/v1/repositories", tags=["code quality"])

SOURCE_EXTENSIONS = {".py", ".js", ".jsx", ".ts", ".tsx"}
IGNORED_PARTS = {
    "node_modules", "vendor", "dist", "build", ".next", ".venv",
    "venv", "__pycache__", "coverage", ".git",
}
MAX_FILES = 80
MAX_FILE_BYTES = 256_000
LONG_FILE_LINES = 500
LONG_FUNCTION_LINES = 50


def _python_metrics(source: str) -> dict:
    tree = ast.parse(source)
    functions = []
    complexities = []

    class Visitor(ast.NodeVisitor):
        def visit_FunctionDef(self, node):
            functions.append((node.name, node.end_lineno - node.lineno + 1))
            self.generic_visit(node)

        visit_AsyncFunctionDef = visit_FunctionDef

    class ComplexityVisitor(ast.NodeVisitor):
        def __init__(self, root):
            self.root = root
            self.value = 1

        def visit_FunctionDef(self, node):
            if node is self.root:
                self.generic_visit(node)

        visit_AsyncFunctionDef = visit_FunctionDef

        def visit_Lambda(self, node):
            return

        def visit_If(self, node):
            self.value += 1
            self.generic_visit(node)

        def visit_For(self, node):
            self.value += 1
            self.generic_visit(node)

        visit_AsyncFor = visit_For

        def visit_While(self, node):
            self.value += 1
            self.generic_visit(node)

        def visit_ExceptHandler(self, node):
            self.value += 1
            self.generic_visit(node)

        def visit_IfExp(self, node):
            self.value += 1
            self.generic_visit(node)

        def visit_BoolOp(self, node):
            self.value += max(0, len(node.values) - 1)
            self.generic_visit(node)

        def visit_comprehension(self, node):
            self.value += 1
            self.generic_visit(node)

        def visit_Match(self, node):
            self.value += len(node.cases)
            self.generic_visit(node)

    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            visitor = ComplexityVisitor(node)
            visitor.visit(node)
            complexities.append(visitor.value)

    Visitor().visit(tree)
    return {
        "functions": len(functions),
        "long_functions": sum(1 for _, length in functions if length > LONG_FUNCTION_LINES),
        "max_function_lines": max((length for _, length in functions), default=0),
        "average_function_complexity": round(sum(complexities) / len(complexities), 2) if complexities else 0,
        "max_function_complexity": max(complexities, default=0),
        "parse_error": None,
    }


def analyze_source(path: str, source: str) -> dict:
    lines = source.splitlines()
    result = {
        "path": path,
        "language": path.rsplit(".", 1)[-1].lower(),
        "lines": len(lines),
        "todo_markers": len(re.findall(r"\b(?:TODO|FIXME|XXX)\b", source, re.IGNORECASE)),
        "long_file": len(lines) > LONG_FILE_LINES,
        "functions": 0,
        "long_functions": 0,
        "max_function_lines": 0,
        "average_function_complexity": None,
        "max_function_complexity": None,
        "parse_error": None,
    }
    if path.endswith(".py"):
        try:
            result.update(_python_metrics(source))
        except SyntaxError as exc:
            result["parse_error"] = f"Python syntax error at line {exc.lineno or '?'}"
    else:
        # A deliberately conservative function-length indicator for JS/TS.
        # It only counts common declaration/arrow-function starts; it is not
        # presented as a full parser or cyclomatic-complexity calculation.
        starts = []
        for index, line in enumerate(lines):
            if re.search(r"\bfunction\b|=>", line):
                starts.append(index)
        result["functions"] = len(starts)
        if starts:
            lengths = [
                (starts[i + 1] if i + 1 < len(starts) else len(lines)) - start
                for i, start in enumerate(starts)
            ]
            result["long_functions"] = sum(length > LONG_FUNCTION_LINES for length in lengths)
            result["max_function_lines"] = max(lengths)
    return result


def _github_get(client: httpx.Client, url: str, token: str, params: dict | None = None):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(429, "GitHub API rate limit reached. Try again later.")
    response.raise_for_status()
    return response.json()


@router.get("/{repository_id}/code-quality")
def repository_code_quality(
    repository_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    repository = db.scalar(
        select(Repository).where(
            Repository.id == repository_id,
            Repository.user_id == user.id,
        )
    )
    if not repository:
        raise HTTPException(404, "Repository not found in this workspace")
    connection = db.scalar(
        select(GitHubConnection).where(GitHubConnection.user_id == user.id)
    )
    if not connection:
        raise HTTPException(409, "Connect GitHub before requesting source analysis")

    token = access_token(connection)
    repo_path = quote(repository.full_name, safe="/")
    tree_url = f"{API}/repos/{repo_path}/git/trees/{quote(repository.default_branch, safe='')}"
    try:
        with httpx.Client(timeout=25) as client:
            tree = _github_get(client, tree_url, token, {"recursive": "1"})
            if tree.get("truncated"):
                raise HTTPException(422, "Repository tree is too large for this analysis. Narrow the repository or branch.")
            candidates = [
                item for item in tree.get("tree", [])
                if item.get("type") == "blob"
                and item.get("size", 0) <= MAX_FILE_BYTES
                and item.get("path", "").rsplit(".", 1)[-1].lower() in {ext.lstrip(".") for ext in SOURCE_EXTENSIONS}
                and not any(part in IGNORED_PARTS for part in item.get("path", "").split("/"))
            ]
            candidates.sort(key=lambda item: item["path"])
            selected_files = candidates[:MAX_FILES]
            reports = []
            for item in selected_files:
                blob = _github_get(client, f"{API}/repos/{repo_path}/git/blobs/{item['sha']}", token)
                try:
                    source = base64.b64decode(blob["content"]).decode("utf-8", errors="replace")
                except (KeyError, ValueError):
                    continue
                reports.append(analyze_source(item["path"], source))
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "GitHub repository or default branch is no longer accessible")
        raise HTTPException(502, "GitHub could not provide source files for analysis")
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach GitHub. Try again shortly.")

    languages = Counter(report["language"] for report in reports)
    parsed_python = [r for r in reports if r["language"] == "py" and r["parse_error"] is None]
    return {
        "repository": repository.full_name,
        "branch": repository.default_branch,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": {
            "files_analyzed": len(reports),
            "files_available": len(candidates),
            "file_limit": MAX_FILES,
            "file_size_limit_bytes": MAX_FILE_BYTES,
            "truncated": len(candidates) > MAX_FILES,
        },
        "summary": {
            "total_lines": sum(r["lines"] for r in reports),
            "long_files": sum(r["long_file"] for r in reports),
            "todo_markers": sum(r["todo_markers"] for r in reports),
            "long_functions": sum(r["long_functions"] for r in reports),
            "python_parse_errors": sum(bool(r["parse_error"]) for r in reports if r["language"] == "py"),
            "average_python_function_complexity": round(
                sum((r["average_function_complexity"] or 0) * r["functions"] for r in parsed_python)
                / max(1, sum(r["functions"] for r in parsed_python)), 2
            ) if any(r["functions"] for r in parsed_python) else 0,
            "max_python_function_complexity": max((r["max_function_complexity"] or 0 for r in parsed_python), default=0),
        },
        "languages": dict(languages),
        "files": reports,
        "methodology": {
            "python_complexity": "AST-based decision-point count; baseline 1 per function",
            "javascript_typescript": "Conservative line-pattern function-length estimate only",
            "limitations": [
                "This is a bounded static inspection, not a full compiler, linter, security audit, or maintainability score.",
                "Only the first 80 eligible source files up to 256 KB each are inspected.",
                "Generated, vendored, dependency, and build directories are excluded.",
                "JavaScript and TypeScript function detection is heuristic and does not calculate cyclomatic complexity.",
            ],
        },
    }

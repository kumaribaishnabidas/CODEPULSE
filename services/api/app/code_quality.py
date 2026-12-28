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
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select

from .snapshot_retention import prune_snapshot_history
from sqlalchemy.orm import Session

from .auth import current_user
from .database import get_db
from .github_integration import API, repository_access_token, headers
from .models import GitHubConnection, Repository, SourceQualitySnapshot, User
from .rate_limit import rate_limit_auth_endpoint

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
        "average_function_lines": round(sum(length for _, length in functions) / len(functions), 2) if functions else 0,
        "average_function_complexity": round(sum(complexities) / len(complexities), 2) if complexities else 0,
        "max_function_complexity": max(complexities, default=0),
        "parse_error": None,
    }


def _javascript_code_mask(source: str) -> str:
    """Blank comments and quoted literals while preserving offsets and newlines."""
    output = list(source)
    index = 0
    state = "code"
    while index < len(source):
        char = source[index]
        next_char = source[index + 1] if index + 1 < len(source) else ""
        if state == "code":
            if char == "/" and next_char == "/":
                output[index] = output[index + 1] = " "
                index += 2
                state = "line_comment"
                continue
            if char == "/" and next_char == "*":
                output[index] = output[index + 1] = " "
                index += 2
                state = "block_comment"
                continue
            if char in ("'", '"', "`"):
                quote_char = char
                output[index] = " "
                index += 1
                state = {"'": "single", '"': "double", "`": "template"}[quote_char]
                continue
        elif state == "line_comment":
            if char == "\n":
                state = "code"
            else:
                output[index] = " "
        elif state == "block_comment":
            if char == "*" and next_char == "/":
                output[index] = output[index + 1] = " "
                index += 2
                state = "code"
                continue
            if char != "\n":
                output[index] = " "
        else:
            quote_char = {"single": "'", "double": '"', "template": "`"}[state]
            if char == "\\":
                if char != "\n":
                    output[index] = " "
                if index + 1 < len(source) and source[index + 1] != "\n":
                    output[index + 1] = " "
                index += 2
                continue
            if char == quote_char:
                output[index] = " "
                state = "code"
            elif char != "\n":
                output[index] = " "
        index += 1
    return "".join(output)


def _javascript_function_lengths(source: str) -> list[int]:
    """Estimate block-bodied declarations/arrows and concise arrow lengths.

    This lightweight scanner ignores comments and quoted strings, balances
    braces for block bodies, and intentionally does not claim full JS/TS parsing.
    """
    code = _javascript_code_mask(source)
    lengths = []
    occupied_arrows = set()

    def body_length(open_brace: int) -> int | None:
        depth = 0
        for position in range(open_brace, len(code)):
            if code[position] == "{":
                depth += 1
            elif code[position] == "}":
                depth -= 1
                if depth == 0:
                    first_line = source.count("\n", 0, open_brace) + 1
                    last_line = source.count("\n", 0, position) + 1
                    return last_line - first_line + 1
        return None

    block_patterns = (
        r"\bfunction\b[^{};]*\{",
        r"(?:\([^{};]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{",
    )
    for pattern in block_patterns:
        for match in re.finditer(pattern, code, re.DOTALL):
            open_brace = match.end() - 1
            length = body_length(open_brace)
            if length is not None:
                lengths.append(length)
                if "=>" in match.group(0):
                    occupied_arrows.add(match.start() + match.group(0).rfind("=>"))

    # Concise arrow expressions have no body brace. Bound their estimate to the
    # expression's physical line; multiline expressions remain an approximation.
    for match in re.finditer(r"=>", code):
        if match.start() in occupied_arrows:
            continue
        line_start = code.rfind("\n", 0, match.start()) + 1
        line_end = code.find("\n", match.end())
        if line_end < 0:
            line_end = len(code)
        expression = code[match.end():line_end].strip()
        if not expression:
            continue
        lengths.append(1)
    return lengths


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
        "average_function_lines": 0,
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
        lengths = _javascript_function_lengths(source)
        result["functions"] = len(lengths)
        result["long_functions"] = sum(length > LONG_FUNCTION_LINES for length in lengths)
        result["max_function_lines"] = max(lengths, default=0)
        result["average_function_lines"] = round(sum(lengths) / len(lengths), 2) if lengths else 0
    return result




def _language_profiles(file_reports: list[dict]) -> list[dict]:
    """Aggregate measured source indicators by language for repository-level context."""
    grouped = {}
    for report in file_reports:
        language = report.get("language", "unknown")
        profile = grouped.setdefault(language, {
            "language": language,
            "files": 0,
            "total_lines": 0,
            "functions": 0,
            "long_functions": 0,
            "long_files": 0,
            "todo_markers": 0,
        })
        profile["files"] += 1
        profile["total_lines"] += report.get("lines", 0)
        profile["functions"] += report.get("functions", 0)
        profile["long_functions"] += report.get("long_functions", 0)
        profile["long_files"] += int(bool(report.get("long_file")))
        profile["todo_markers"] += report.get("todo_markers", 0)
    return sorted(grouped.values(), key=lambda item: (-item["total_lines"], item["language"]))


def calculate_maintenance_score(summary: dict, files_analyzed: int, file_reports: list[dict] | None = None) -> dict:
    """Return an explainable heuristic index from measured source indicators.

    This is a bounded maintenance-signal index, not an industry-standard quality
    rating. Factors with no applicable data are excluded and remaining weights
    are normalized, so repositories without Python are not penalized for that.
    """
    if files_analyzed <= 0:
        return {
            "score": None,
            "band": "Insufficient data",
            "factors": [],
            "method": "Weighted penalty index; available factor weights are normalized to 100.",
        }

    factors = []

    def add_factor(key, label, observed, weight, threshold, penalty_ratio, available=True):
        if not available:
            return
        penalty = round(weight * min(max(penalty_ratio, 0), 1), 2)
        factors.append({
            "key": key,
            "label": label,
            "observed": observed,
            "weight": weight,
            "penalty": penalty,
            "threshold": threshold,
        })

    long_file_rate = summary.get("long_files", 0) / files_analyzed
    add_factor(
        "long_files", "Files over 500 lines",
        f"{summary.get('long_files', 0)} / {files_analyzed} files", 15,
        "25% of analyzed files", long_file_rate / 0.25,
    )

    total_functions = summary.get("functions", 0)
    long_function_rate = summary.get("long_functions", 0) / max(total_functions, 1)
    add_factor(
        "long_functions", "Functions over 50 lines",
        f"{summary.get('long_functions', 0)} / {total_functions} detected functions", 25,
        "25% of detected functions", long_function_rate / 0.25,
        available=total_functions > 0,
    )

    total_lines = summary.get("total_lines", 0)
    todo_density = summary.get("todo_markers", 0) * 1000 / max(total_lines, 1)
    add_factor(
        "todo_density", "TODO / FIXME / XXX marker density",
        f"{todo_density:.2f} per 1,000 lines", 10,
        "10 markers per 1,000 lines", todo_density / 10,
    )

    python_files = summary.get("python_files", 0)
    parse_errors = summary.get("python_parse_errors", 0)
    parse_error_rate = parse_errors / max(python_files, 1)
    add_factor(
        "python_parse_errors", "Python files with syntax errors",
        f"{parse_errors} / {python_files} Python files", 25,
        "20% of analyzed Python files", parse_error_rate / 0.20,
        available=python_files > 0,
    )

    average_complexity = summary.get("average_python_function_complexity")
    python_functions = summary.get("python_functions", 0)
    add_factor(
        "python_complexity", "Average Python decision-point complexity",
        average_complexity, 25, "Average complexity of 10 or higher",
        (max((average_complexity or 1) - 1, 0) / 9),
        available=python_functions > 0 and average_complexity is not None,
    )

    active_weight = sum(factor["weight"] for factor in factors)
    total_penalty = sum(factor["penalty"] for factor in factors)
    score = max(0, min(100, round(100 - (total_penalty / active_weight * 100))))
    if score >= 85:
        band = "Strong"
    elif score >= 70:
        band = "Moderate"
    elif score >= 50:
        band = "Needs attention"
    else:
        band = "High attention"

    recommendation_catalog = {
        "long_files": (
            "Review the longest source files and consider separating cohesive responsibilities into smaller modules.",
            "Split files only where boundaries improve cohesion; line count alone is not a defect.",
        ),
        "long_functions": (
            "Review long functions for distinct responsibilities and extract well-named helpers where that improves readability and testability.",
            "Prioritize the longest detected functions; JavaScript and TypeScript detections are approximate.",
        ),
        "todo_density": (
            "Triage TODO, FIXME and XXX markers: convert valid outstanding work into tracked issues and remove obsolete markers.",
            "Markers are not automatically defects; inspect their context before changing code.",
        ),
        "python_parse_errors": (
            "Fix Python syntax errors in the reported files and run the project's Python test and lint checks.",
            "The parser reports syntax validity only, not runtime correctness.",
        ),
        "python_complexity": (
            "Review Python functions with the highest decision-point complexity; simplify branching or extract independently testable logic where appropriate.",
            "Complexity is an AST-based approximation and should guide review, not dictate refactoring.",
        ),
    }
    recommendations = [
        {
            "key": factor["key"],
            "title": factor["label"],
            "priority": "High" if factor["penalty"] >= factor["weight"] * 0.75 else "Review",
            "action": recommendation_catalog[factor["key"]][0],
            "caveat": recommendation_catalog[factor["key"]][1],
            "penalty": factor["penalty"],
            "affected_files": [
                report["path"]
                for report in (file_reports or [])
                if (
                    (factor["key"] == "long_files" and report.get("long_file"))
                    or (factor["key"] == "long_functions" and report.get("long_functions", 0) > 0)
                    or (factor["key"] == "todo_density" and report.get("todo_markers", 0) > 0)
                    or (factor["key"] == "python_parse_errors" and report.get("language") == "py" and report.get("parse_error"))
                    or (factor["key"] == "python_complexity" and report.get("language") == "py" and (report.get("max_function_complexity") or 0) >= 10)
                )
            ][:5],
        }
        for factor in factors
        if factor["penalty"] > 0
    ]
    recommendations.sort(
        key=lambda item: (item["priority"] != "High", -item["penalty"], item["key"])
    )

    return {
        "score": score,
        "band": band,
        "factors": factors,
        "recommendations": recommendations,
        "method": "100 minus the weighted average of capped factor penalties; active weights are normalized to 100.",
    }

def _github_get(client: httpx.Client, url: str, token: str, params: dict | None = None):
    response = client.get(url, headers=headers(token), params=params)
    if response.status_code == 401:
        raise HTTPException(401, "GitHub authorization was revoked. Reconnect GitHub.")
    if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
        raise HTTPException(429, "GitHub API rate limit reached. Try again later.")
    response.raise_for_status()
    return response.json()


@router.get("/{repository_id}/code-quality", dependencies=[Depends(rate_limit_auth_endpoint("repository_code_quality", 5, 300))])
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
    token = repository_access_token(connection, repository)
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
    result = {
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
            "functions": sum(r["functions"] for r in reports),
            "long_functions": sum(r["long_functions"] for r in reports),
            "python_files": sum(r["language"] == "py" for r in reports),
            "python_functions": sum(r["functions"] for r in parsed_python),
            "python_parse_errors": sum(bool(r["parse_error"]) for r in reports if r["language"] == "py"),
            "average_python_function_complexity": round(
                sum((r["average_function_complexity"] or 0) * r["functions"] for r in parsed_python)
                / max(1, sum(r["functions"] for r in parsed_python)), 2
            ) if any(r["functions"] for r in parsed_python) else None,
            "max_python_function_complexity": max((r["max_function_complexity"] or 0 for r in parsed_python), default=0),
        },
        "languages": dict(languages),
        "language_profiles": _language_profiles(reports),
        "files": reports,
        "maintenance_health": calculate_maintenance_score(
            {
                "long_files": sum(r["long_file"] for r in reports),
                "long_functions": sum(r["long_functions"] for r in reports),
                "functions": sum(r["functions"] for r in reports),
                "todo_markers": sum(r["todo_markers"] for r in reports),
                "total_lines": sum(r["lines"] for r in reports),
                "python_files": sum(r["language"] == "py" for r in reports),
                "python_parse_errors": sum(bool(r["parse_error"]) for r in reports if r["language"] == "py"),
                "python_functions": sum(r["functions"] for r in parsed_python),
                "average_python_function_complexity": round(
                    sum((r["average_function_complexity"] or 0) * r["functions"] for r in parsed_python)
                    / max(1, sum(r["functions"] for r in parsed_python)), 2
                ) if any(r["functions"] for r in parsed_python) else None,
            },
            len(reports),
            reports,
        ),
        "methodology": {
            "python_complexity": "AST-based decision-point count; baseline 1 per function",
            "javascript_typescript": "Conservative line-pattern function-length estimate only",
            "limitations": [
                "This is a bounded static inspection with a separate heuristic maintenance-signal index; it is not a full compiler, linter, security audit, or definitive maintainability score.",
                "Only the first 80 eligible source files up to 256 KB each are inspected.",
                "Generated, vendored, dependency, and build directories are excluded.",
                "JavaScript and TypeScript function detection is heuristic and does not calculate cyclomatic complexity.",
            ],
        },
    }

    db.add(SourceQualitySnapshot(
        repository_id=repository.id,
        user_id=user.id,
        captured_at=datetime.fromisoformat(result["generated_at"]),
        summary=result["summary"],
        maintenance_health=result["maintenance_health"],
        language_profiles=result["language_profiles"],
    ))
    db.flush()
    prune_snapshot_history(db, SourceQualitySnapshot, repository.id, user.id)
    db.commit()
    return result


@router.get("/{repository_id}/code-quality/snapshots")
def repository_source_quality_snapshots(
    repository_id: str,
    limit: int = Query(default=12, ge=1, le=100),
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

    snapshots = db.scalars(
        select(SourceQualitySnapshot)
        .where(
            SourceQualitySnapshot.repository_id == repository.id,
            SourceQualitySnapshot.user_id == user.id,
        )
        .order_by(SourceQualitySnapshot.captured_at.desc())
        .limit(limit)
    ).all()
    return {
        "repository_id": repository.id,
        "snapshots": [
            {
                "id": snapshot.id,
                "captured_at": snapshot.captured_at.isoformat(),
                "summary": snapshot.summary,
                "maintenance_health": snapshot.maintenance_health,
                "language_profiles": snapshot.language_profiles,
            }
            for snapshot in snapshots
        ],
    }

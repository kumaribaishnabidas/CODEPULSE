"""Shared bounded retention for repository history snapshots."""
from sqlalchemy import delete, select
from sqlalchemy.orm import Session


def prune_snapshot_history(
    db: Session,
    model,
    repository_id: str,
    user_id: str,
    keep: int = 100,
) -> int:
    """Keep the newest requested number of snapshots for one user's repository.

    The caller flushes its new snapshot first so it participates in the ordered
    retention query. A stable ID tie-breaker handles equal capture timestamps.
    """
    if keep < 1:
        raise ValueError("Snapshot retention must keep at least one record")

    stale_ids = (
        select(model.id)
        .where(model.repository_id == repository_id, model.user_id == user_id)
        .order_by(model.captured_at.desc(), model.id.desc())
        .offset(keep)
    )
    result = db.execute(
        delete(model).where(
            model.repository_id == repository_id,
            model.user_id == user_id,
            model.id.in_(stale_ids),
        )
    )
    return result.rowcount or 0

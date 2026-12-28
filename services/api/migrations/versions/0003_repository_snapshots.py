"""Persist repository metrics from successful insight refreshes."""
from alembic import op
import sqlalchemy as sa

revision = "0003_repository_snapshots"
down_revision = "0002_github"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "repository_snapshots",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("repository_id", sa.String(36), sa.ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("metrics", sa.JSON(), nullable=False),
        sa.Column("weekly_commit_activity", sa.JSON(), nullable=False),
    )
    op.create_index("ix_repository_snapshots_repository_id", "repository_snapshots", ["repository_id"])
    op.create_index("ix_repository_snapshots_user_id", "repository_snapshots", ["user_id"])
    op.create_index("ix_repository_snapshots_captured_at", "repository_snapshots", ["captured_at"])


def downgrade():
    op.drop_index("ix_repository_snapshots_captured_at", table_name="repository_snapshots")
    op.drop_index("ix_repository_snapshots_user_id", table_name="repository_snapshots")
    op.drop_index("ix_repository_snapshots_repository_id", table_name="repository_snapshots")
    op.drop_table("repository_snapshots")

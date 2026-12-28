"""Persist successful source-quality analysis summaries."""

from alembic import op
import sqlalchemy as sa

revision = "0004_source_quality_snapshots"
down_revision = "0003_repository_snapshots"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "source_quality_snapshots",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("repository_id", sa.String(36), sa.ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("summary", sa.JSON(), nullable=False),
        sa.Column("maintenance_health", sa.JSON(), nullable=False),
        sa.Column("language_profiles", sa.JSON(), nullable=False),
    )
    op.create_index("ix_source_quality_snapshots_repository_id", "source_quality_snapshots", ["repository_id"])
    op.create_index("ix_source_quality_snapshots_user_id", "source_quality_snapshots", ["user_id"])
    op.create_index("ix_source_quality_snapshots_captured_at", "source_quality_snapshots", ["captured_at"])


def downgrade():
    op.drop_index("ix_source_quality_snapshots_captured_at", table_name="source_quality_snapshots")
    op.drop_index("ix_source_quality_snapshots_user_id", table_name="source_quality_snapshots")
    op.drop_index("ix_source_quality_snapshots_repository_id", table_name="source_quality_snapshots")
    op.drop_table("source_quality_snapshots")

"""Persist one-time GitHub OAuth state nonces."""
from alembic import op
import sqlalchemy as sa

revision = "0005_github_oauth_states"
down_revision = "0004_source_quality_snapshots"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "github_oauth_states",
        sa.Column("nonce", sa.String(128), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_github_oauth_states_user_id", "github_oauth_states", ["user_id"])
    op.create_index("ix_github_oauth_states_expires_at", "github_oauth_states", ["expires_at"])


def downgrade():
    op.drop_index("ix_github_oauth_states_expires_at", table_name="github_oauth_states")
    op.drop_index("ix_github_oauth_states_user_id", table_name="github_oauth_states")
    op.drop_table("github_oauth_states")

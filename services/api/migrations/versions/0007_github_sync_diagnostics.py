"""Record GitHub repository synchronization attempts and failures."""

from alembic import op
import sqlalchemy as sa

revision = "0007_github_sync_diagnostics"
down_revision = "0006_unique_user_repositories"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("github_connections") as batch_op:
        batch_op.add_column(sa.Column("last_attempted_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_sync_error", sa.String(length=500), nullable=True))


def downgrade():
    with op.batch_alter_table("github_connections") as batch_op:
        batch_op.drop_column("last_sync_error")
        batch_op.drop_column("last_attempted_at")

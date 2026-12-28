"""Add GitHub connections and repository catalog."""
from alembic import op
import sqlalchemy as sa

revision = "0002_github"
down_revision = "0001_auth"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("github_connections",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("github_user_id", sa.String(40), nullable=False),
        sa.Column("github_login", sa.String(100), nullable=False),
        sa.Column("encrypted_access_token", sa.String(2048), nullable=False),
        sa.Column("scopes", sa.String(255), nullable=False, server_default=""),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True)))
    op.create_index("ix_github_connections_user_id", "github_connections", ["user_id"], unique=True)
    op.create_table("repositories",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("github_repo_id", sa.String(40), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("full_name", sa.String(400), nullable=False),
        sa.Column("description", sa.String(1000)),
        sa.Column("html_url", sa.String(500), nullable=False),
        sa.Column("default_branch", sa.String(200), nullable=False),
        sa.Column("is_private", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("stars", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("forks", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("language", sa.String(100)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_repositories_user_id", "repositories", ["user_id"])
    op.create_index("ix_repositories_user_github_id", "repositories", ["user_id", "github_repo_id"], unique=True)

def downgrade():
    op.drop_index("ix_repositories_user_github_id", table_name="repositories")
    op.drop_index("ix_repositories_user_id", table_name="repositories")
    op.drop_table("repositories")
    op.drop_index("ix_github_connections_user_id", table_name="github_connections")
    op.drop_table("github_connections")

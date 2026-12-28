"""Prevent duplicate repository records for the same user and GitHub repository."""

from alembic import op
import sqlalchemy as sa

revision = "0006_unique_user_repositories"
down_revision = "0005_github_oauth_states"
branch_labels = None
depends_on = None


def upgrade():
    # Keep the oldest record if earlier sync races created duplicates.
    op.execute(
        sa.text(
            """
            DELETE FROM repositories
            WHERE id NOT IN (
                SELECT MIN(id)
                FROM repositories
                GROUP BY user_id, github_repo_id
            )
            """
        )
    )
    with op.batch_alter_table("repositories") as batch_op:
        batch_op.create_unique_constraint(
            "uq_repositories_user_github_repo",
            ["user_id", "github_repo_id"],
        )


def downgrade():
    with op.batch_alter_table("repositories") as batch_op:
        batch_op.drop_constraint(
            "uq_repositories_user_github_repo",
            type_="unique",
        )

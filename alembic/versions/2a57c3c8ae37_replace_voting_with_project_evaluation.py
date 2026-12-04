"""replace voting with project evaluation

Revision ID: 2a57c3c8ae37
Revises: 7ef451c35eca
Create Date: 2026-11-30 17:12:00.786402

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '2a57c3c8ae37'
down_revision: Union[str, Sequence[str], None] = '7ef451c35eca'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    op.drop_table('votes')

    op.add_column(
        'hackathons',
        sa.Column(
            'leaderboard_published',
            sa.Boolean(),
            server_default=sa.text('false'),
            nullable=False
        )
    )

    op.add_column(
        'submissions',
        sa.Column('score', sa.Integer(), nullable=True)
    )

    op.create_check_constraint(
        'submission_score_range',
        'submissions',
        'score >= 1 AND score <= 10'
    )


def downgrade() -> None:
    """Downgrade schema."""

    op.drop_constraint(
        'submission_score_range',
        'submissions',
        type_='check'
    )

    op.drop_column('submissions', 'score')

    op.drop_column('hackathons', 'leaderboard_published')

    op.create_table(
        'votes',
        sa.Column('user_id', sa.INTEGER(), autoincrement=False, nullable=False),
        sa.Column('submission_id', sa.INTEGER(), autoincrement=False, nullable=False),
        sa.Column('score', sa.INTEGER(), autoincrement=False, nullable=False),
        sa.CheckConstraint(
            'score >= 1 AND score <= 10',
            name=op.f('score_range')
        ),
        sa.ForeignKeyConstraint(
            ['submission_id'],
            ['submissions.id'],
            name=op.f('votes_submission_id_fkey'),
            ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id'],
            name=op.f('votes_user_id_fkey'),
            ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint(
            'user_id',
            'submission_id',
            name=op.f('votes_pkey')
        )
    )
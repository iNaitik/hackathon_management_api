
"""change hackathon model

Revision ID: 44b8da8f04de
Revises: aa0058bf8762
"""

from typing import Sequence, Union

from alembic import op


revision: str = '44b8da8f04de'
down_revision: Union[str, Sequence[str], None] = 'aa0058bf8762'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass

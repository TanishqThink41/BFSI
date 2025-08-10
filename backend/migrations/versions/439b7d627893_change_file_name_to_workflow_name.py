"""change_file_name_to_workflow_name

Revision ID: 439b7d627893
Revises: f5efda6819f7
Create Date: 2025-04-07 12:43:15.116003

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '439b7d627893'
down_revision: Union[str, None] = 'f5efda6819f7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass

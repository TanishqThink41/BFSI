"""added format mappings table

Revision ID: 54567b412544
Revises: 00b0fcf87ad9
Create Date: 2025-04-14 15:33:38.428848

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '54567b412544'
down_revision: Union[str, None] = '00b0fcf87ad9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass

"""added format mappings table

Revision ID: e76c9207d1f9
Revises: 54567b412544
Create Date: 2025-04-14 15:35:43.776153

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e76c9207d1f9'
down_revision: Union[str, None] = '54567b412544'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass

"""added format mappings table

Revision ID: 00b0fcf87ad9
Revises: 11350232a344
Create Date: 2025-04-14 15:32:22.737990

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '00b0fcf87ad9'
down_revision: Union[str, None] = '11350232a344'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass

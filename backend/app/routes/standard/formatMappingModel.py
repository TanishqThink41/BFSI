from sqlalchemy import Integer, String, ForeignKey, DateTime, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from app.utils.db import Base
from typing import Optional
from sqlalchemy.ext.mutable import MutableList  # Import MutableList
from sqlalchemy.dialects.postgresql import JSONB
from app.routes.profile.profileModels import User

class FormatMapping(Base):
    __tablename__ = "format_mapping"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # format_name: Mapped[str] = mapped_column(String, nullable=False)
    # csv_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    header_mapping: Mapped[list[dict]] = mapped_column(
        MutableList.as_mutable(JSONB), default=list
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="format_mappings")
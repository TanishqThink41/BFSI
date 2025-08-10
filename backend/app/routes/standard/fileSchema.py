from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class FileCreate(BaseModel):
    file_name: str
    created_by: int
    csv_content: Optional[str] = None

class FileResponse(BaseModel):
    id: int
    file_name: str
    csv_content: Optional[str] = None
    created_at: datetime
    created_by: int

    class Config:
        orm_mode = True

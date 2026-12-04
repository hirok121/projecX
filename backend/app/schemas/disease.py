"""
Disease Pydantic Schemas
"""

from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime


class DiseaseBase(BaseModel):
    """Base schema for Disease."""

    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = None
    blog_link: Optional[str] = Field(None, max_length=500)


class DiseaseCreate(DiseaseBase):
    """Schema for creating a disease."""

    pass


class DiseaseUpdate(BaseModel):
    """Changes to a disease: only the fields sent are changed, and null clears one."""

    name: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[str] = None
    blog_link: Optional[str] = Field(None, max_length=500)
    is_active: Optional[bool] = None

    @field_validator("name", "is_active")
    @classmethod
    def required_fields_cannot_be_cleared(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class DiseaseResponse(DiseaseBase):
    """Schema for disease response."""

    id: int
    storage_path: str
    # Read from the disease's active models, not typed in by an admin
    available_modalities: List[str] = Field(default_factory=list, validation_alias="model_modalities")
    blog_link: Optional[str] = Field(None, max_length=500)
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

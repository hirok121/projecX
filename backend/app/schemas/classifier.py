"""
Classifier Pydantic Schemas
"""

from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime


class ClassifierBase(BaseModel):
    """Base schema for Classifier."""

    name: str = Field(..., min_length=1, max_length=200)
    disease_id: int = Field(..., gt=0)
    modality: str = Field(..., description="Must be one of: MRI, CT, X-Ray, Tabular")
    title: Optional[str] = None
    description: Optional[str] = None
    authors: Optional[str] = None
    origin: Optional[str] = Field(None, max_length=255)
    blog_link: Optional[str] = Field(None, max_length=500)
    paper_link: Optional[str] = Field(None, max_length=500)
    model_type: Optional[str] = None
    required_features: Optional[List[str]] = None
    feature_metadata: Optional[dict] = None
    accuracy: Optional[float] = Field(None, ge=0, le=1)
    precision: Optional[float] = Field(None, ge=0, le=1)
    recall: Optional[float] = Field(None, ge=0, le=1)
    f1_score: Optional[float] = Field(None, ge=0, le=1)
    auc_roc: Optional[float] = Field(None, ge=0, le=1)
    sensitivity: Optional[float] = Field(None, ge=0, le=1)
    specificity: Optional[float] = Field(None, ge=0, le=1)
    training_date: Optional[datetime] = None
    training_samples: Optional[int] = None
    version: Optional[str] = None


class ClassifierCreate(BaseModel):
    """Schema for creating a classifier - Step 1: Basic Info."""

    name: str = Field(..., min_length=1, max_length=200)
    disease_id: int = Field(..., gt=0)
    modality: str = Field(..., description="Must be one of: MRI, CT, X-Ray, Tabular")
    title: Optional[str] = None
    description: Optional[str] = None
    authors: Optional[str] = None
    origin: Optional[str] = Field(None, max_length=255)
    blog_link: Optional[str] = Field(None, max_length=500)
    paper_link: Optional[str] = Field(None, max_length=500)
    model_type: Optional[str] = None
    version: Optional[str] = None


class ClassifierUpdate(BaseModel):
    """
    Changes to a classifier: only the fields sent are changed, and null clears one.

    disease_id and modality cannot be changed. Switching a model on (is_active) is
    refused unless its files pass a test prediction.
    """

    name: Optional[str] = Field(None, min_length=1, max_length=200)
    title: Optional[str] = None
    description: Optional[str] = None
    authors: Optional[str] = None
    origin: Optional[str] = Field(None, max_length=255)
    blog_link: Optional[str] = Field(None, max_length=500)
    paper_link: Optional[str] = Field(None, max_length=500)
    model_type: Optional[str] = None
    version: Optional[str] = None
    is_active: Optional[bool] = None

    feature_metadata: Optional[dict] = None
    accuracy: Optional[float] = Field(None, ge=0, le=1)
    precision: Optional[float] = Field(None, ge=0, le=1)
    recall: Optional[float] = Field(None, ge=0, le=1)
    f1_score: Optional[float] = Field(None, ge=0, le=1)
    auc_roc: Optional[float] = Field(None, ge=0, le=1)
    sensitivity: Optional[float] = Field(None, ge=0, le=1)
    specificity: Optional[float] = Field(None, ge=0, le=1)
    training_date: Optional[datetime] = None
    training_samples: Optional[int] = Field(None, ge=0)

    @field_validator("name", "is_active")
    @classmethod
    def required_fields_cannot_be_cleared(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class ClassifierListResponse(BaseModel):
    """Schema for classifier list response: what a model card shows."""

    id: int
    name: str
    modality: str
    title: Optional[str] = None
    model_type: Optional[str] = None
    version: Optional[str] = None
    precision: Optional[float] = None
    recall: Optional[float] = None
    f1_score: Optional[float] = None
    auc_roc: Optional[float] = None
    sensitivity: Optional[float] = None
    specificity: Optional[float] = None
    training_date: Optional[datetime] = None
    training_samples: Optional[int] = None
    example_image_url: Optional[str] = None
    description: Optional[str] = None
    authors: Optional[str] = None
    origin: Optional[str] = Field(None, max_length=255)
    blog_link: Optional[str] = None
    paper_link: Optional[str] = None
    required_features: Optional[List[str]] = None
    accuracy: Optional[float] = None
    disease_id: int
    disease_name: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True


class ClassifierResponse(ClassifierBase):
    """Schema for classifier response - Full details."""

    id: int
    model_path: str
    example_image_url: Optional[str] = None
    disease_name: Optional[str] = None
    feature_metadata: Optional[dict] = None
    blog_link: Optional[str] = Field(None, max_length=500)
    paper_link: Optional[str] = Field(None, max_length=500)
    training_date: Optional[datetime] = None
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

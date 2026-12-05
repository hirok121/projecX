"""
Classifier Router - CRUD endpoints for classifier management
"""

from fastapi import APIRouter, Depends, UploadFile, File, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from app.db.connection import get_db
from app.services.classifier_service import ClassifierService
from app.schemas.classifier import (
    ClassifierCreate,
    ClassifierUpdate,
    ClassifierResponse,
    ClassifierListResponse,
)
from app.core.logging import log_endpoint_activity, track_endpoint_performance
from app.routers.dependencies import get_current_admin

router = APIRouter(prefix="/classifiers", tags=["classifiers"])
ADMIN_ONLY = [Depends(get_current_admin)]


@router.post("/", response_model=ClassifierResponse, dependencies=ADMIN_ONLY)
@track_endpoint_performance("classifier", "create")
def create_classifier(classifier_data: ClassifierCreate, db: Session = Depends(get_db)):
    """
    Create a new classifier - Step 1: Basic Information.

    Creates classifier with basic info including title, description, authors, and links.
    """
    log_endpoint_activity(
        "classifier",
        "create_classifier",
        additional_info={
            "name": classifier_data.name,
            "disease_id": classifier_data.disease_id,
        },
    )

    return ClassifierService.create_classifier(db=db, classifier_data=classifier_data)


@router.put("/{classifier_id}/model", dependencies=ADMIN_ONLY)
@track_endpoint_performance("classifier", "upload_model")
def upload_model(
    classifier_id: int,
    model_file: UploadFile = File(...),
    config_file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Upload or replace a classifier's model.

    - Tabular: model_file is a fitted sklearn Pipeline (.pkl/.joblib); config.json is
      {"features": [...], "class_names": {...}, "smoke_test": {...}}
    - Image: model_file is .h5, .keras, .pt, .pth or .onnx; config.json describes
      the input, preprocessing and output

    The model is test-predicted after upload and switched on only if that works.
    """
    log_endpoint_activity("classifier", "upload_model", additional_info={"classifier_id": classifier_id})
    result = ClassifierService.upload_model(
        db=db, classifier_id=classifier_id, model_file=model_file, config_file=config_file
    )
    return {"message": "Model uploaded", **result}


@router.put("/{classifier_id}/example-image", response_model=ClassifierResponse, dependencies=ADMIN_ONLY)
@track_endpoint_performance("classifier", "example_image")
def upload_example_image(
    classifier_id: int, image: UploadFile = File(...), db: Session = Depends(get_db)
):
    """Upload or replace the sample image shown for an image model."""
    log_endpoint_activity("classifier", "example_image", additional_info={"classifier_id": classifier_id})
    return ClassifierService.set_example_image(
        db=db, classifier_id=classifier_id, filename=image.filename, file_obj=image.file
    )


@router.get("/", response_model=List[ClassifierListResponse])
@track_endpoint_performance("classifier", "list")
def list_classifiers(
    disease_id: Optional[int] = None,
    modality: Optional[str] = None,
    is_active: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Get list of classifiers with optional filters - Summary view only.

    Returns: name, modality, description, authors, links, required_features, accuracy
    Excludes: feature_metadata, detailed metrics

    Note: is_active defaults to None (returns all classifiers).
    Set to True for active only, False for inactive only.
    """
    log_endpoint_activity(
        "classifier",
        "list_classifiers",
        additional_info={"disease_id": disease_id, "modality": modality},
    )

    return ClassifierService.get_classifiers(
        db=db,
        disease_id=disease_id,
        modality=modality,
        is_active=is_active,
        skip=skip,
        limit=limit,
    )


@router.get("/{classifier_id}", response_model=ClassifierResponse)
@track_endpoint_performance("classifier", "get")
def get_classifier(classifier_id: int, db: Session = Depends(get_db)):
    """
    Get a specific classifier by ID - Full details.

    Returns all fields including feature_metadata and all metrics.
    """
    log_endpoint_activity(
        "classifier", "get_classifier", additional_info={"classifier_id": classifier_id}
    )

    return ClassifierService.get_classifier(db=db, classifier_id=classifier_id)


@router.patch("/{classifier_id}", response_model=ClassifierResponse, dependencies=ADMIN_ONLY)
@track_endpoint_performance("classifier", "update")
def update_classifier(
    classifier_id: int, classifier_data: ClassifierUpdate, db: Session = Depends(get_db)
):
    """
    Change any of a classifier's details or metrics, or switch it on or off (is_active).

    Only the fields sent are changed. disease_id and modality cannot be changed.
    """
    log_endpoint_activity("classifier", "update_classifier", additional_info={"classifier_id": classifier_id})
    return ClassifierService.update_classifier(
        db=db, classifier_id=classifier_id, classifier_data=classifier_data
    )


@router.delete("/{classifier_id}", dependencies=ADMIN_ONLY)
@track_endpoint_performance("classifier", "delete")
def delete_classifier(classifier_id: int, db: Session = Depends(get_db)):
    """Delete a classifier and its storage directory."""
    log_endpoint_activity(
        "classifier",
        "delete_classifier",
        additional_info={"classifier_id": classifier_id},
    )

    ClassifierService.delete_classifier(db=db, classifier_id=classifier_id)
    return {"message": "Classifier deleted successfully"}

"""
Classifier Service - Business logic for classifier management
"""

from sqlalchemy.orm import Session, contains_eager
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, UploadFile

from app.models.classifier import Classifier, ModalityType
from app.models.disease import Disease
from app.schemas.classifier import ClassifierCreate, ClassifierUpdate
from app.services.storage_service import StorageService
from app.engines.validation import MODEL_META_FILE, read_model_meta, smoke_test, write_model_meta
from app.engines.gentabengine import PIPELINE_FILE, CONFIG_FILE as TABULAR_CONFIG_FILE
import json
import logging
import os
import uuid

from app.services import file_storage

IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"]

logger = logging.getLogger(__name__)


class ClassifierService:
    """Service for managing classifiers."""

    @staticmethod
    def create_classifier(
        db: Session,
        classifier_data: ClassifierCreate,
    ) -> Classifier:
        """
        Create a new classifier with storage directory - Step 1: Basic Info.

        Args:
            db: Database session
            classifier_data: ClassifierCreate schema with classifier data

        Returns:
            Classifier: Created classifier instance

        Raises:
            HTTPException: If validation fails
        """
        # Verify disease exists
        disease = (
            db.query(Disease).filter(Disease.id == classifier_data.disease_id).first()
        )
        if not disease:
            raise HTTPException(status_code=404, detail="Disease not found")

        # Validate modality
        try:
            modality_enum = ModalityType(classifier_data.modality)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid modality. Must be one of: {[m.value for m in ModalityType]}",
            )

        # Create classifier (model_path auto-generated via UUID)
        # Set is_active=False initially - will be activated after files are uploaded
        classifier = Classifier(
            name=classifier_data.name,
            disease_id=classifier_data.disease_id,
            modality=modality_enum,
            title=classifier_data.title,
            description=classifier_data.description,
            authors=classifier_data.authors,
            origin=classifier_data.origin,
            blog_link=classifier_data.blog_link,
            paper_link=classifier_data.paper_link,
            model_type=classifier_data.model_type,
            version=classifier_data.version,
            is_active=False,  # Inactive until model files are uploaded
        )

        try:
            # Add to database to generate model_path
            db.add(classifier)
            db.flush()  # Get the UUID without committing

            # Create storage directory
            StorageService.create_classifier_directory(
                disease.storage_path, classifier.model_path
            )

            db.commit()
            db.refresh(classifier)

            logger.info(
                f"✅ Created classifier: {classifier.name} (ID: {classifier.id})"
            )
            return classifier

        except Exception as e:
            db.rollback()
            logger.error(f"❌ Failed to create classifier: {str(e)}")
            raise HTTPException(
                status_code=500, detail=f"Failed to create classifier: {str(e)}"
            )

    @staticmethod
    def upload_model(
        db: Session, classifier_id: int, model_file: UploadFile, config_file: UploadFile
    ) -> Dict[str, Any]:
        """Save a model and its config.json, test-predict it, and switch it on if that works."""
        classifier = ClassifierService.get_classifier(db, classifier_id)
        if not config_file.filename.lower().endswith(".json"):
            raise HTTPException(status_code=400, detail="Config file must be a .json file")

        if classifier.modality == ModalityType.TABULAR:
            if not model_file.filename.lower().endswith((".pkl", ".joblib")):
                raise HTTPException(
                    status_code=400, detail="A tabular model must be a .pkl or .joblib file"
                )
            result = ClassifierService.upload_pipeline_files(
                db, classifier_id, pipeline_file=model_file, config_file=config_file
            )
            return {
                "saved_files": result["saved_files"],
                "features": result["extracted_features"],
                "smoke_test": result["smoke_test"],
            }

        saved = ClassifierService.upload_image_model_file(
            db, classifier_id, model_file=model_file, config_file=config_file
        )
        smoke = saved.pop("smoke_test")
        return {"saved_files": saved, "features": [], "smoke_test": smoke}

    @staticmethod
    def upload_pipeline_files(
        db: Session,
        classifier_id: int,
        pipeline_file: UploadFile,
        config_file: UploadFile,
    ) -> Dict[str, Any]:
        """
        Upload a tabular model as one fitted sklearn Pipeline (pipeline.pkl)
        plus config.json ({"features": [...], "class_names": ..., "smoke_test": ...}).
        Replaces the previous model files. Activated only if the smoke test passes.
        """
        classifier = db.query(Classifier).filter(Classifier.id == classifier_id).first()
        if not classifier:
            raise HTTPException(status_code=404, detail="Classifier not found")
        if classifier.modality != ModalityType.TABULAR:
            raise HTTPException(
                status_code=400,
                detail="Pipeline upload is for tabular classifiers only.",
            )
        disease = classifier.disease
        if not disease:
            raise HTTPException(status_code=404, detail="Associated disease not found")

        config_bytes = config_file.file.read()
        try:
            config = json.loads(config_bytes)
        except (ValueError, UnicodeDecodeError) as e:
            raise HTTPException(status_code=400, detail=f"config.json is not valid JSON: {e}")
        features = config.get("features") if isinstance(config, dict) else None
        if not isinstance(features, list) or not features or not all(
            isinstance(f, str) for f in features
        ):
            raise HTTPException(
                status_code=400,
                detail="config.json must contain a non-empty 'features' list of column names",
            )

        try:
            ClassifierService._clear_model_files(disease, classifier)
            saved_paths = StorageService.save_model_files(
                disease.storage_path,
                classifier.model_path,
                {PIPELINE_FILE: pipeline_file.file, TABULAR_CONFIG_FILE: config_bytes},
            )
            classifier.required_features = features
            db.commit()
        except Exception as e:
            logger.error(f"❌ Failed to save pipeline files: {str(e)}")
            raise HTTPException(
                status_code=500, detail=f"Failed to save pipeline files: {str(e)}"
            )

        smoke = ClassifierService._smoke_test_and_activate(db, classifier, disease)
        return {
            "saved_files": saved_paths,
            "extracted_features": features,
            "feature_count": len(features),
            "smoke_test": smoke,
        }

    @staticmethod
    def _clear_model_files(disease: Disease, classifier: Classifier):
        """Remove the previous upload, so a model folder only ever holds one model."""
        model_dir = StorageService.get_classifier_directory(
            disease.storage_path, classifier.model_path
        )
        if model_dir.is_dir():
            for path in model_dir.iterdir():
                if path.is_file():
                    path.unlink()

    @staticmethod
    def _smoke_test_and_activate(
        db: Session, classifier: Classifier, disease: Disease
    ) -> Dict[str, Any]:
        """Run one test prediction on the saved files; activate only if it passes."""
        model_dir = str(
            StorageService.get_classifier_directory(disease.storage_path, classifier.model_path)
        )
        result = smoke_test(model_dir, classifier.modality)
        write_model_meta(model_dir, result)

        classifier.is_active = result["ok"]
        db.commit()
        db.refresh(classifier)

        if not result["ok"]:
            logger.warning(
                f"⚠️ Smoke test failed for classifier {classifier.name} "
                f"(ID: {classifier.id}): {result['error']}"
            )
            raise HTTPException(
                status_code=400,
                detail=(
                    "Model files were saved, but the test prediction failed, so the "
                    f"classifier was not activated: {result['error']}"
                ),
            )
        for warning in result["warnings"]:
            logger.warning(f"⚠️ Classifier {classifier.id}: {warning}")
        logger.info(
            f"✅ Smoke test passed, activated classifier: {classifier.name} (ID: {classifier.id})"
        )
        return result

    @staticmethod
    def get_classifier(db: Session, classifier_id: int) -> Classifier:
        """Get a classifier by ID."""
        classifier = db.query(Classifier).filter(Classifier.id == classifier_id).first()
        if not classifier:
            raise HTTPException(status_code=404, detail="Classifier not found")

        # Add disease_name
        if classifier.disease:
            classifier.disease_name = classifier.disease.name

        return classifier

    @staticmethod
    def get_classifiers(
        db: Session,
        disease_id: Optional[int] = None,
        modality: Optional[str] = None,
        is_active: Optional[bool] = None,
        skip: int = 0,
        limit: int = 100,
    ) -> List[Classifier]:
        """
        Get list of classifiers with filters.

        Args:
            is_active: None = all classifiers, True = active only, False = inactive only
        """
        # The disease name comes from the same query, not one query per disease.
        query = (
            db.query(Classifier)
            .join(Disease, Classifier.disease_id == Disease.id)
            .options(contains_eager(Classifier.disease))
        )

        if disease_id is not None:
            query = query.filter(Classifier.disease_id == disease_id)

        if modality is not None:
            query = query.filter(Classifier.modality == modality)

        if is_active is not None:
            query = query.filter(Classifier.is_active == is_active)

        classifiers = query.offset(skip).limit(limit).all()

        # Add disease_name to each classifier
        for classifier in classifiers:
            if classifier.disease:
                classifier.disease_name = classifier.disease.name

        return classifiers

    @staticmethod
    def update_classifier(
        db: Session,
        classifier_id: int,
        classifier_data: ClassifierUpdate,
    ) -> Classifier:
        """Apply the fields that were sent. Null clears an optional field."""
        classifier = ClassifierService.get_classifier(db, classifier_id)
        changes = classifier_data.model_dump(exclude_unset=True)

        # Checked before anything changes, so a refused request saves nothing.
        if changes.get("is_active") and not classifier.is_active:
            ClassifierService._require_working_model(classifier)

        for field, value in changes.items():
            setattr(classifier, field, value)

        try:
            db.commit()
            db.refresh(classifier)
            logger.info(
                f"✅ Updated classifier: {classifier.name} (ID: {classifier.id})"
            )
            return classifier
        except Exception as e:
            db.rollback()
            logger.error(f"❌ Failed to update classifier: {str(e)}")
            raise HTTPException(
                status_code=500, detail=f"Failed to update classifier: {str(e)}"
            )

    @staticmethod
    def _require_working_model(classifier: Classifier):
        """Refuse to switch on a classifier whose files have not passed a test prediction."""
        model_dir = StorageService.get_classifier_directory(
            classifier.disease.storage_path, classifier.model_path
        )
        if read_model_meta(str(model_dir)).get("ok"):
            return
        if not model_dir.is_dir() or not any(p.name != MODEL_META_FILE for p in model_dir.iterdir()):
            raise HTTPException(
                status_code=400,
                detail="This model can't be switched on: no model files have been uploaded.",
            )
        # Never tested (uploaded before tests existed) or it failed last time: test it now.
        result = smoke_test(str(model_dir), classifier.modality)
        write_model_meta(str(model_dir), result)
        if not result["ok"]:
            raise HTTPException(
                status_code=400,
                detail=f"This model can't be switched on because its test prediction failed: {result['error']}",
            )

    @staticmethod
    def upload_image_model_file(
        db: Session,
        classifier_id: int,
        model_file: UploadFile,
        config_file: UploadFile,
    ) -> Dict[str, str]:
        """
        Upload model file and config.json for image classifier - Step 2 (Image).

        Args:
            db: Database session
            classifier_id: Classifier ID
            model_file: Model file (.h5, .pt, .pth, .onnx, .keras)
            config_file: config.json file with model configuration

        Returns:
            Dict with saved file paths

        Raises:
            HTTPException: If classifier not found or file save fails
        """
        classifier = db.query(Classifier).filter(Classifier.id == classifier_id).first()
        if not classifier:
            raise HTTPException(status_code=404, detail="Classifier not found")

        # Validate modality
        if classifier.modality == ModalityType.TABULAR:
            raise HTTPException(
                status_code=400,
                detail="This upload is for image models only.",
            )

        disease = classifier.disease
        if not disease:
            raise HTTPException(status_code=404, detail="Associated disease not found")

        # Validate model file extension
        valid_extensions = [".h5", ".pt", ".pth", ".onnx", ".keras"]
        file_ext = model_file.filename[model_file.filename.rfind(".") :].lower()
        if file_ext not in valid_extensions:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file type. Must be one of: {', '.join(valid_extensions)}",
            )

        try:
            ClassifierService._clear_model_files(disease, classifier)

            # Save both model file and config.json
            files = {
                f"model{file_ext}": model_file.file,
                "config.json": config_file.file,
            }
            saved_paths = StorageService.save_model_files(
                disease.storage_path, classifier.model_path, files
            )

            smoke = ClassifierService._smoke_test_and_activate(db, classifier, disease)
            return {**saved_paths, "smoke_test": smoke}

        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"❌ Failed to upload image model files: {str(e)}")
            raise HTTPException(
                status_code=500, detail=f"Failed to upload image model files: {str(e)}"
            )

    @staticmethod
    def set_example_image(db: Session, classifier_id: int, filename: str, file_obj) -> Classifier:
        """Store a sample image for an image model."""
        classifier = ClassifierService.get_classifier(db, classifier_id)
        if classifier.modality == ModalityType.TABULAR:
            raise HTTPException(status_code=400, detail="Only image models have an example image.")

        extension = os.path.splitext(filename or "")[1].lower()
        if extension not in IMAGE_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid image type. Allowed: {', '.join(IMAGE_EXTENSIONS)}",
            )
        previous = classifier.example_image_url
        reference = file_storage.save(f"classifiers/{classifier.id}", filename, file_obj)
        classifier.example_image_url = file_storage.url_for(reference)
        try:
            db.commit()
        except Exception:
            db.rollback()
            file_storage.delete(reference)
            raise
        file_storage.delete(previous)
        db.refresh(classifier)
        return classifier

    @staticmethod
    def delete_classifier(db: Session, classifier_id: int) -> bool:
        """
        Delete a classifier and its storage directory.

        Args:
            db: Database session
            classifier_id: ID of classifier to delete

        Returns:
            bool: True if deleted successfully

        Raises:
            HTTPException: If classifier not found
        """
        classifier = ClassifierService.get_classifier(db, classifier_id)
        disease = classifier.disease

        if not disease:
            raise HTTPException(status_code=404, detail="Associated disease not found")

        # Past results point at this model, so it must stay. Checked before anything changes.
        from app.models.diagnosis import Diagnosis

        used = db.query(Diagnosis).filter(Diagnosis.classifier_id == classifier.id).count()
        if used:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"This model can't be deleted because {used} diagnos"
                    f"{'is uses' if used == 1 else 'es use'} it. Switch it off instead."
                ),
            )

        try:
            # Database first: if that fails, the model files are still there and it still works.
            example_image = classifier.example_image_url
            db.delete(classifier)
            db.commit()
            file_storage.delete(example_image)
            try:
                StorageService.delete_classifier_directory(
                    disease.storage_path, classifier.model_path
                )
            except Exception as e:
                logger.warning(f"Deleted classifier {classifier.id}, but not its files: {e}")

            logger.info(
                f"✅ Deleted classifier: {classifier.name} (ID: {classifier.id})"
            )
            return True

        except Exception as e:
            db.rollback()
            logger.error(f"❌ Failed to delete classifier: {str(e)}")
            raise HTTPException(
                status_code=500, detail=f"Failed to delete classifier: {str(e)}"
            )

"""
genimgengine.py -
genimgengine -> General Image Engine
General Purpose ML Model Predictor for Image Data

This script provides a generalized approach to make predictions with any image ML model
by providing a model directory path containing the model and config files.

Required files in model directory:
- config.json: Configuration file with model settings
- model file: (e.g., model.h5, model.pt, model.onnx)
"""

import os
import sys
import json
import warnings
import glob
from typing import Dict, Any, Optional, Tuple
import numpy as np

# Suppress warnings BEFORE importing frameworks
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"  # Suppress TF warnings (3 = ERROR only)
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"  # Disable oneDNN
os.environ["ABSL_MIN_LOG_LEVEL"] = "3"  # Suppress ABSL warnings
warnings.filterwarnings("ignore")

import cv2


class GeneralImagePredictor:
    """
    A generalized predictor for image data that works with any ML model
    given a model directory with config and model files.
    """

    def __init__(self, model_dir: str, model_name: str = "Image Model"):
        """
        Initialize the general image predictor.

        Args:
            model_dir: Directory containing config.json and model file
            model_name: Name of the model for display purposes
        """
        self.model_name = model_name
        self.model_dir = model_dir
        self.config = None
        self.model = None
        self.framework = None

        self._load_config()
        self._load_model()

    def _load_config(self):
        """Load configuration from config.json"""
        config_path = os.path.join(self.model_dir, "config.json")

        if not os.path.exists(config_path):
            raise FileNotFoundError(f"Config file not found: {config_path}")

        try:
            with open(config_path, "r") as f:
                self.config = json.load(f)

            # Validate required config fields
            required_fields = ["framework", "input", "output"]
            for field in required_fields:
                if field not in self.config:
                    raise ValueError(f"Missing required config field: {field}")

            self.framework = self.config["framework"]

        except Exception as e:
            raise Exception(f"Error loading config: {str(e)}")

    def _load_model(self):
        """Load model based on framework specified in config"""
        # Define expected extensions for each framework
        framework_extensions = {
            "tensorflow": [".h5", ".keras", ".pb"],
            "pytorch": [".pt", ".pth"],
            "onnx": [".onnx"],
        }

        # Get expected extensions for this framework
        extensions = framework_extensions.get(self.framework, [])

        # Search for model files with expected extensions
        model_path = None
        for ext in extensions:
            pattern = os.path.join(self.model_dir, f"*{ext}")
            matches = glob.glob(pattern)
            if matches:
                model_path = matches[0]  # Take the first match
                break

        if model_path is None:
            raise FileNotFoundError(
                f"No model file found in {self.model_dir} "
                f"with extensions {extensions} for framework '{self.framework}'"
            )

        try:
            if self.framework == "tensorflow":
                import tensorflow as tf

                # Suppress ABSL logging
                import absl.logging

                absl.logging.set_verbosity(absl.logging.ERROR)

                self.model = tf.keras.models.load_model(model_path)

            elif self.framework == "onnx":
                import onnxruntime as ort

                self.model = ort.InferenceSession(model_path)

            elif self.framework == "pytorch":
                import torch

                self.model = torch.jit.load(model_path)
                self.model.eval()

            else:
                raise ValueError(f"Unsupported framework: {self.framework}")

        except Exception as e:
            raise Exception(f"Error loading model: {str(e)}")

    def _preprocess_image(self, image_path: str) -> np.ndarray:
        """
        Preprocess image according to config specifications.

        Args:
            image_path: Path to the input image

        Returns:
            Preprocessed numpy array ready for prediction
        """
        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Image not found: {image_path}")

        # Read image
        img = cv2.imread(image_path, cv2.IMREAD_UNCHANGED)
        if img is None:
            raise ValueError(f"Failed to read image: {image_path}")

        img = img.astype(np.float32)

        # ----------------------------------------------
        # 1. Infer current color mode by channel count
        # ----------------------------------------------
        if img.ndim == 3 and img.shape[2] == 3:
            current_mode = "rgb"
        else:
            current_mode = "grayscale"

        target_mode = self.config["input"].get("color_mode", "rgb")

        # ----------------------------------------------
        # 2. Color conversion
        # ----------------------------------------------
        if current_mode != target_mode:
            if target_mode == "grayscale":
                img = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
            elif target_mode == "rgb":
                img = cv2.cvtColor(img, cv2.COLOR_GRAY2RGB)
            elif target_mode == "bgr":
                img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
            else:
                raise ValueError(f"Unsupported color_mode: {target_mode}")

        # ----------------------------------------------
        # 3. Resize
        # ----------------------------------------------
        target_width = self.config["input"]["width"]
        target_height = self.config["input"]["height"]
        img = cv2.resize(img, (target_width, target_height))

        # ----------------------------------------------
        # 4. Preprocessing (normalization/standardization)
        # ----------------------------------------------
        preprocessing = self.config.get("preprocessing", {"type": "scale"})
        ptype = preprocessing.get("type", "scale")

        max_val = img.max()
        mean = img.mean()
        std = img.std()

        if ptype == "scale":
            # Scale to [0,1] only if raw
            if max_val > 1.5:
                img /= 255.0

        elif ptype == "z":
            # Apply only if not already z-scored
            if not (abs(mean) < 0.1 and 0.8 < std < 1.2):
                img = (img - mean) / (std + 1e-8)

        elif ptype == "standard":
            # Standard normalization (mean/std)
            if not (abs(mean) < 0.1 and 0.8 < std < 1.2):
                img = (img - mean) / (std + 1e-8)

        elif ptype == "none":
            pass

        else:
            raise ValueError(f"Unknown preprocessing type: {ptype}")

        # ----------------------------------------------
        # 5. Channel fix
        # ----------------------------------------------
        if img.ndim == 2:
            img = img[..., None]

        target_channels = self.config["input"]["channels"]
        if img.shape[-1] == 1 and target_channels == 3:
            img = np.repeat(img, 3, axis=-1)

        # ----------------------------------------------
        # 6. Add batch dimension
        # ----------------------------------------------
        img = img[None, ...]

        return img

    def _predict_raw(self, preprocessed_image: np.ndarray) -> np.ndarray:
        """
        Run prediction on preprocessed image based on framework.

        Args:
            preprocessed_image: Preprocessed numpy array

        Returns:
            Raw prediction probabilities
        """
        if self.framework == "tensorflow":
            preds = self.model.predict(preprocessed_image, verbose=0)[0]

        elif self.framework == "onnx":
            input_name = self.model.get_inputs()[0].name
            preds = self.model.run(None, {input_name: preprocessed_image})[0][0]

        elif self.framework == "pytorch":
            import torch

            with torch.no_grad():
                preds = self.model(torch.from_numpy(preprocessed_image)).numpy()[0]

        else:
            raise ValueError(f"Unsupported framework: {self.framework}")

        return preds

    def predict(self, image_path: str) -> Dict[str, Any]:
        """
        Make predictions on an image.

        Args:
            image_path: Path to the input image

        Returns:
            Dictionary with:
                - model_name: Name of the model
                - prediction_class: Predicted class name
                - class_probability: Dict with probability for each class
                - confidence: Highest probability value
                - error: Empty string if success, error message if failure
        """
        if self.model is None:
            return {
                "model_name": self.model_name,
                "prediction_class": "Unknown",
                "class_probability": {},
                "confidence": 0.0,
                "error": f"{self.model_name} not loaded",
            }

        try:
            # Preprocess image
            preprocessed_img = self._preprocess_image(image_path)

            # Get predictions
            probabilities = self._predict_raw(preprocessed_img)

            # Get class names from config
            class_names = self.config["output"].get("class_names", [])

            if not class_names:
                raise ValueError("No class_names defined in config")

            # Find predicted class
            predicted_idx = int(np.argmax(probabilities))
            predicted_class = class_names[predicted_idx]
            confidence = float(probabilities[predicted_idx])

            # Format all class probabilities
            class_probabilities = {
                class_name: float(prob)
                for class_name, prob in zip(class_names, probabilities)
            }

            result = {
                "model_name": self.model_name,
                "prediction_class": predicted_class,
                "class_probability": class_probabilities,
                "confidence": confidence,
                "error": "",
            }

            return result

        except Exception as e:
            return {
                "model_name": self.model_name,
                "prediction_class": "Unknown",
                "class_probability": {},
                "confidence": 0.0,
                "error": str(e),
            }

    def predict_with_details(
        self, image_path: str
    ) -> Tuple[str, float, Dict[str, float]]:
        """
        Make predictions and return detailed results.

        Args:
            image_path: Path to the input image

        Returns:
            Tuple of (predicted_class, confidence, all_probabilities)
        """
        result = self.predict(image_path)

        if result["error"]:
            raise Exception(result["error"])

        return (
            result["prediction_class"],
            result["confidence"],
            result["class_probability"],
        )


def load_model(
    model_dir: str, model_name: str = "Image Model"
) -> GeneralImagePredictor:
    """
    Convenience function to load an image model from a directory.

    Args:
        model_dir: Directory containing config.json and model file
        model_name: Display name for the model

    Returns:
        GeneralImagePredictor instance

    Example:
        predictor = load_model('path/to/model_dir', 'Brain MRI Classifier')
        result = predictor.predict('path/to/image.jpg')
    """
    return GeneralImagePredictor(model_dir=model_dir, model_name=model_name)


# Example usage
if __name__ == "__main__":

    image_path = "./generalized/1.jpg"
    model_dir = "./generalized"

    print("=" * 80)
    print("General Purpose Image Model Predictor - Testing")
    print("=" * 80)

    try:
        # Load model
        print(f"\nLoading model from: {model_dir}")
        predictor = load_model(model_dir, "Alzheimer Classifier")
        print(f"Framework: {predictor.framework}")
        print(f"Model loaded successfully")

        # Make prediction
        print(f"\nProcessing image: {image_path}")
        result = predictor.predict(image_path)

        # Display results
        print("\n" + "=" * 80)
        print("PREDICTION RESULTS")
        print("=" * 80)

        if result["error"]:
            print(f"❌ Error: {result['error']}")
        else:
            print(f"Model: {result['model_name']}")
            print(f"Prediction: {result['prediction_class']}")
            print(f"Confidence: {result['confidence']:.2%}")

            print("\nClass Probabilities:")
            for class_name, prob in result["class_probability"].items():
                bar = "█" * int(prob * 50)
                print(f"  {class_name:20s}: {prob:6.2%} {bar}")

        print("\n" + "=" * 80)
        print("Testing Complete")
        print("=" * 80)

    except Exception as e:
        print(f"\n❌ Error: {str(e)}")
        sys.exit(1)

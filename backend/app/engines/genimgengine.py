"""
genimgengine -> General Image Engine

Runs any image classification model from a directory containing:
- config.json: model settings (see config_template.json)
- one model file: .h5/.keras (tensorflow), .onnx (onnx), .pt/.pth (pytorch, TorchScript)

Preprocessing is done exactly as config.json says (no guessing):
  read (always converted to RGB) -> colour mode -> resize -> normalize -> channels -> layout
"""

import os
import json
import glob
import warnings
from typing import Dict, Any, Tuple

import numpy as np

# Suppress warnings BEFORE importing frameworks
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"  # TF errors only
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"
os.environ["ABSL_MIN_LOG_LEVEL"] = "3"
warnings.filterwarnings("ignore")

import cv2

FRAMEWORK_EXTENSIONS = {
    "tensorflow": [".keras", ".h5", ".pb"],
    "pytorch": [".pt", ".pth"],
    "onnx": [".onnx"],
}


# ---------------------------------------------------------------------------
# Pure functions (no ML framework needed) - unit tested in test_image_engine.py
# ---------------------------------------------------------------------------


def read_image(image_path: str) -> Tuple[np.ndarray, float]:
    """Read an image file.

    Returns:
        (image, max_value): float32 image in RGB order (H, W, 3) or grayscale (H, W),
        and the maximum value of its original dtype (255 for 8-bit, 65535 for 16-bit).
    """
    if image_path.lower().endswith(".dcm"):
        raise ValueError(
            "DICOM files are not supported yet. Please upload a PNG or JPEG export."
        )
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Image not found: {image_path}")

    img = cv2.imread(image_path, cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError(f"Failed to read image: {image_path}")

    if np.issubdtype(img.dtype, np.integer):
        max_value = float(np.iinfo(img.dtype).max)
    else:
        max_value = 1.0

    # OpenCV loads colour images as BGR(A); convert to RGB once here.
    if img.ndim == 3 and img.shape[2] == 4:
        img = cv2.cvtColor(img, cv2.COLOR_BGRA2RGB)
    elif img.ndim == 3 and img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    elif img.ndim == 3 and img.shape[2] == 1:
        img = img[..., 0]

    return img.astype(np.float32), max_value


def resolve_layout(config: Dict[str, Any]) -> str:
    """Tensor layout the model expects: 'nhwc' (TF default) or 'nchw' (PyTorch default)."""
    layout = config["input"].get("layout")
    if layout:
        layout = layout.lower()
        if layout not in ("nhwc", "nchw"):
            raise ValueError(f"Unsupported input.layout: {layout}")
        return layout
    return "nchw" if config.get("framework") == "pytorch" else "nhwc"


def preprocess(img: np.ndarray, max_value: float, config: Dict[str, Any]) -> np.ndarray:
    """Turn an RGB/grayscale image from read_image() into a model input batch of 1."""
    inp = config["input"]
    color_mode = inp.get("color_mode", "rgb").lower()
    channels = int(inp.get("channels", 3))
    if color_mode not in ("rgb", "bgr", "grayscale"):
        raise ValueError(f"Unsupported color_mode: {color_mode}")

    img = img.astype(np.float32)

    # 1. Colour
    is_color = img.ndim == 3
    if (color_mode == "grayscale" or channels == 1) and is_color:
        img = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)

    # 2. Resize (cv2 takes (width, height))
    img = cv2.resize(img, (int(inp["width"]), int(inp["height"])))

    # 3. Channel count
    if img.ndim == 2:
        img = img[..., None]
    if channels == 3 and img.shape[-1] == 1:
        img = np.repeat(img, 3, axis=-1)
    if channels == 3 and color_mode == "bgr":
        img = img[..., ::-1]

    # 4. Normalize
    prep = config.get("preprocessing", {"type": "scale"})
    ptype = prep.get("type", "scale")
    if ptype == "scale":
        img = img / max_value
    elif ptype == "mean_std":
        mean = np.asarray(prep["mean"], np.float32)
        std = np.asarray(prep["std"], np.float32)
        img = (img / max_value - mean) / std
    elif ptype in ("z", "standard"):
        img = (img - img.mean()) / (img.std() + 1e-8)
    elif ptype == "none":
        pass
    else:
        raise ValueError(f"Unknown preprocessing type: {ptype}")

    # 5. Layout + batch dimension
    if resolve_layout(config) == "nchw":
        img = np.transpose(img, (2, 0, 1))
    return np.ascontiguousarray(img[None, ...], dtype=np.float32)


def postprocess(raw: np.ndarray, config: Dict[str, Any]) -> np.ndarray:
    """Turn raw model output for one image into probabilities aligned with class_names."""
    out = config["output"]
    class_names = out.get("class_names", [])
    activation = out.get("activation", "none").lower()

    values = np.asarray(raw, dtype=np.float64).reshape(-1)

    if activation == "softmax":
        exp = np.exp(values - values.max())
        values = exp / exp.sum()
    elif activation == "sigmoid":
        values = 1.0 / (1.0 + np.exp(-values))
    elif activation != "none":
        raise ValueError(f"Unknown output.activation: {activation}")

    # A single output for two classes is P(class_names[1]).
    if values.size == 1 and len(class_names) == 2:
        values = np.array([1.0 - values[0], values[0]])

    if values.size != len(class_names):
        raise ValueError(
            f"Model returned {values.size} outputs but config has "
            f"{len(class_names)} class_names"
        )
    return values


# ---------------------------------------------------------------------------
# Predictor
# ---------------------------------------------------------------------------


class GeneralImagePredictor:
    """Loads one image model directory and predicts on image files."""

    def __init__(self, model_dir: str, model_name: str = "Image Model"):
        self.model_name = model_name
        self.model_dir = model_dir
        self.config = None
        self.model = None
        self.framework = None

        self._load_config()
        self._load_model()

    def _load_config(self):
        config_path = os.path.join(self.model_dir, "config.json")
        if not os.path.exists(config_path):
            raise FileNotFoundError(f"Config file not found: {config_path}")

        with open(config_path, "r") as f:
            self.config = json.load(f)

        for field in ["framework", "input", "output"]:
            if field not in self.config:
                raise ValueError(f"Missing required config field: {field}")
        if not self.config["output"].get("class_names"):
            raise ValueError("No class_names defined in config")

        self.framework = self.config["framework"]
        if self.framework not in FRAMEWORK_EXTENSIONS:
            raise ValueError(f"Unsupported framework: {self.framework}")

    def _find_model_file(self) -> str:
        extensions = FRAMEWORK_EXTENSIONS[self.framework]
        for ext in extensions:
            matches = sorted(glob.glob(os.path.join(self.model_dir, f"*{ext}")))
            if matches:
                return matches[0]
        raise FileNotFoundError(
            f"No model file found in {self.model_dir} with extensions {extensions} "
            f"for framework '{self.framework}'"
        )

    def _load_model(self):
        model_path = self._find_model_file()

        if self.framework == "tensorflow":
            import tensorflow as tf
            import absl.logging

            absl.logging.set_verbosity(absl.logging.ERROR)
            self.model = tf.keras.models.load_model(model_path)

        elif self.framework == "onnx":
            try:
                import onnxruntime as ort
            except ImportError as e:
                raise ImportError("onnxruntime is not installed on the server") from e
            self.model = ort.InferenceSession(model_path)
            self._infer_onnx_layout()

        elif self.framework == "pytorch":
            try:
                import torch
            except ImportError as e:
                raise ImportError(
                    "PyTorch is not installed on the server. "
                    "Please export the model to ONNX and upload the .onnx file."
                ) from e
            self.model = torch.jit.load(model_path, map_location="cpu")
            self.model.eval()

    def _infer_onnx_layout(self):
        """ONNX models come from PyTorch (NCHW) or TF (NHWC); read it from the input shape."""
        if self.config["input"].get("layout"):
            return
        shape = self.model.get_inputs()[0].shape
        channels = int(self.config["input"].get("channels", 3))
        if len(shape) == 4 and shape[1] == channels:
            self.config["input"]["layout"] = "nchw"
        else:
            self.config["input"]["layout"] = "nhwc"

    def _predict_raw(self, batch: np.ndarray) -> np.ndarray:
        if self.framework == "tensorflow":
            return self.model.predict(batch, verbose=0)[0]
        if self.framework == "onnx":
            input_name = self.model.get_inputs()[0].name
            return self.model.run(None, {input_name: batch})[0][0]
        if self.framework == "pytorch":
            import torch

            with torch.no_grad():
                return self.model(torch.from_numpy(batch)).numpy()[0]
        raise ValueError(f"Unsupported framework: {self.framework}")

    def predict_array(self, img: np.ndarray, max_value: float = 255.0) -> Dict[str, Any]:
        """Predict on an already-read image (see read_image). Raises on failure."""
        batch = preprocess(img, max_value, self.config)
        probabilities = postprocess(self._predict_raw(batch), self.config)
        class_names = self.config["output"]["class_names"]
        idx = int(np.argmax(probabilities))
        return {
            "model_name": self.model_name,
            "prediction_class": class_names[idx],
            "class_probability": {
                name: float(p) for name, p in zip(class_names, probabilities)
            },
            "confidence": float(probabilities[idx]),
            "error": "",
        }

    def predict(self, image_path: str) -> Dict[str, Any]:
        """Predict on an image file. Never raises; errors go in result['error']."""
        try:
            img, max_value = read_image(image_path)
            return self.predict_array(img, max_value)
        except Exception as e:
            return {
                "model_name": self.model_name,
                "prediction_class": "Unknown",
                "class_probability": {},
                "confidence": 0.0,
                "error": str(e),
            }


def load_model(model_dir: str, model_name: str = "Image Model") -> GeneralImagePredictor:
    """Load an image model directory (config.json + model file)."""
    return GeneralImagePredictor(model_dir=model_dir, model_name=model_name)

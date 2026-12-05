"""Small synthetic tabular/image models written to disk, shared by the ML engine tests."""

import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["f1", "f2", "f3"]
POSITIVE = {"f1": 2.0, "f2": 1.0, "f3": 0.0}
NEGATIVE = {"f1": -2.0, "f2": -1.0, "f3": 0.0}


def make_data(labels=(0, 1)):
    rng = np.random.default_rng(0)
    X = pd.DataFrame(rng.normal(size=(80, 3)), columns=FEATURES)
    score = X["f1"] + 0.5 * X["f2"]
    y = np.where(score > 0, labels[1], labels[0])
    return X, y


def write_old_format(d):
    """The retired five-file layout. Only the names matter: it is no longer read."""
    os.makedirs(d, exist_ok=True)
    for name in ("features.pkl", "imputer.pkl", "scaler.pkl", "model.pkl", "class.pkl"):
        with open(os.path.join(d, name), "wb") as f:
            f.write(b"old")
    return str(d)


def write_pipeline(d, labels=(0, 1), class_names="default", extra_config=None):
    os.makedirs(d, exist_ok=True)
    X, y = make_data(labels)
    pipe = Pipeline(
        [("imputer", SimpleImputer()), ("scaler", StandardScaler()), ("model", LogisticRegression())]
    ).fit(X, y)
    joblib.dump(pipe, os.path.join(d, "pipeline.pkl"))
    config = {"features": FEATURES}
    if class_names == "default":
        config["class_names"] = {str(labels[0]): "neg", str(labels[1]): "pos"}
    elif class_names is not None:
        config["class_names"] = class_names
    config.update(extra_config or {})
    with open(os.path.join(d, "config.json"), "w") as f:
        json.dump(config, f)
    return str(d)


def write_keras_image_model(d, class_names=("a", "b"), n_outputs=2):
    """Tiny Keras model: 8x8 RGB -> softmax over n_outputs. Needs TensorFlow."""
    import tensorflow as tf

    os.makedirs(d, exist_ok=True)
    inputs = tf.keras.Input((8, 8, 3))
    x = tf.keras.layers.GlobalAveragePooling2D()(inputs)
    outputs = tf.keras.layers.Dense(n_outputs, activation="softmax")(x)
    tf.keras.Model(inputs, outputs).save(os.path.join(d, "model.keras"))
    config = {
        "framework": "tensorflow",
        "input": {"height": 8, "width": 8, "channels": 3, "color_mode": "rgb"},
        "preprocessing": {"type": "scale"},
        "output": {"class_names": list(class_names)},
    }
    with open(os.path.join(d, "config.json"), "w") as f:
        json.dump(config, f)
    return str(d)

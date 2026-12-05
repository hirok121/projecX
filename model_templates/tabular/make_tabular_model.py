"""
Tabular model template: train a model on a table of values and save the two files DeepMed
needs, pipeline.pkl and config.json.

Run it as it is to get a working demo (breast cancer data that ships with scikit-learn),
then change the SETTINGS for your own CSV file.

    python make_tabular_model.py
"""

import csv
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.datasets import load_breast_cancer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# ===================== SETTINGS =====================
CSV_FILE = None  # e.g. "data/my_patients.csv". None = use the demo data.
TARGET = "target"  # the CSV column that holds the answer

# The inputs, using the column names in your data. Patients see these names on the form.
FEATURES = [
    "mean radius",
    "mean texture",
    "mean smoothness",
    "mean concavity",
    "worst area",
    "worst concave points",
]

# What each value of TARGET means. With two classes, make the disease the larger value (1),
# so that precision and recall describe finding the disease.
CLASS_NAMES = {0: "Benign", 1: "Malignant"}

# Optional help shown next to each input. Leave a unit empty if there is none;
# do not write words such as "dimensionless".
INPUT_INFO = {
    "mean radius": {"unit": "", "description": "Average size of the cell nuclei"},
    "mean texture": {"unit": "", "description": "Variation in grey levels"},
    "mean smoothness": {"unit": "", "description": "How even the nucleus outlines are"},
    "mean concavity": {"unit": "", "description": "How deep the dents in the outlines are"},
    "worst area": {"unit": "", "description": "Area of the largest nuclei"},
    "worst concave points": {"unit": "", "description": "Dents in the most irregular nuclei"},
}

SEED = 42
OUTPUT = Path(__file__).parent / "output"
# ====================================================


def load_data():
    """Return the inputs as a DataFrame and the answers as a Series."""
    if CSV_FILE:
        table = pd.read_csv(CSV_FILE)
        table = table.dropna(subset=[TARGET])
        return table[FEATURES], table[TARGET]
    demo = load_breast_cancer(as_frame=True)
    # In this dataset 0 means malignant; flip it so that 1 = malignant.
    return demo.data[FEATURES], 1 - demo.target


def build_pipeline():
    """Every preparation step must be inside the pipeline: the server only has raw values.

    Use only classes from installed libraries. Your own functions, classes or lambdas
    cannot be loaded by the server.
    """
    return Pipeline(
        [
            ("fill_missing", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
            ("model", LogisticRegression(max_iter=1000)),  # swap in any scikit-learn classifier
        ]
    )


def main():
    X, y = load_data()
    unknown = set(y.unique()) - set(CLASS_NAMES)
    if unknown:
        raise SystemExit(f"CLASS_NAMES has no name for these values of the target: {unknown}")

    # The test part is only for reporting. Do not tune the model on it. If one patient has
    # several rows, split by patient instead, or the figures will be too good.
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=SEED, stratify=y
    )
    pipeline = build_pipeline().fit(X_train, y_train)

    predicted = pipeline.predict(X_test)
    two = len(pipeline.classes_) == 2
    options = {"pos_label": pipeline.classes_[1]} if two else {"average": "macro"}
    metrics = {
        "accuracy": accuracy_score(y_test, predicted),
        "precision": precision_score(y_test, predicted, zero_division=0, **options),
        "recall": recall_score(y_test, predicted, zero_division=0, **options),
        "f1_score": f1_score(y_test, predicted, zero_division=0, **options),
    }
    metrics = {k: round(float(v), 4) for k, v in metrics.items()}

    OUTPUT.mkdir(exist_ok=True)
    joblib.dump(pipeline, OUTPUT / "pipeline.pkl")

    # One example the server predicts after upload, to check the model behaves the same there.
    example = X_test.iloc[[0]]
    label = pipeline.predict(example)[0]
    config = {
        "features": FEATURES,
        "class_names": {str(k): v for k, v in CLASS_NAMES.items()},
        "smoke_test": {
            "input": {f: float(example.iloc[0][f]) for f in FEATURES if not np.isnan(example.iloc[0][f])},
            "expected_class": CLASS_NAMES[label.item() if hasattr(label, "item") else label],
        },
    }
    (OUTPUT / "config.json").write_text(json.dumps(config, indent=2), encoding="utf-8")
    (OUTPUT / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    with open(OUTPUT / "inputs.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["input", "unit", "range", "description"])
        for name in FEATURES:
            info = INPUT_INFO.get(name, {})
            low, high = X_train[name].min(), X_train[name].max()
            writer.writerow([name, info.get("unit", ""), f"{low:.4g} - {high:.4g}", info.get("description", "")])

    print(f"\nSaved to {OUTPUT}")
    print("Upload these two files: pipeline.pkl and config.json")
    print(f"\nFigures for the admin form (test set of {len(X_test)}; trained on {len(X_train)}):")
    for key, value in metrics.items():
        print(f"  {key:10} {value}")
    print("\nInputs table (unit, range, description): see inputs.csv")
    print("The ranges there are the lowest and highest training values. If you know the")
    print("clinical reference ranges, type those instead.")


if __name__ == "__main__":
    main()

"""
Image model template: train a small TensorFlow/Keras classifier and save the two files
DeepMed needs, model.keras and config.json.

Run it as it is to get a working demo (made-up pictures: "abnormal" ones have a bright
spot), then set DATA_FOLDER to your own images. The demo is NOT a medical model.

    python make_image_model.py
"""

import json
from pathlib import Path

import cv2
import keras
import numpy as np
from sklearn.metrics import accuracy_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split

# ===================== SETTINGS =====================
# A folder with one sub-folder per class, each holding PNG or JPG images:
#   data/normal/*.png    data/abnormal/*.png
DATA_FOLDER = None  # e.g. "data". None = use the made-up demo pictures.

# Sub-folder names, in the order of the model's outputs. With two classes put the
# disease second, so that sensitivity and AUC describe finding it.
CLASS_NAMES = ["normal", "abnormal"]

IMAGE_SIZE = 64  # pictures are resized to IMAGE_SIZE x IMAGE_SIZE
CHANNELS = 1  # 1 = grayscale, 3 = colour
EPOCHS = 8
SEED = 42
OUTPUT = Path(__file__).parent / "output"
# ====================================================


def prepare(image):
    """Turn an image (grayscale, or colour in RGB order) into the model's input.

    The server repeats exactly these steps, as described in config.json. If you change
    them here, change "input" and "preprocessing" in write_config() too.
    """
    if CHANNELS == 1 and image.ndim == 3:
        image = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    image = cv2.resize(image.astype(np.float32), (IMAGE_SIZE, IMAGE_SIZE))
    if image.ndim == 2:
        image = image[..., None]
    if CHANNELS == 3 and image.shape[-1] == 1:
        image = np.repeat(image, 3, axis=-1)
    return image / 255.0  # 8-bit images


def read_image(path):
    image = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if image is None:
        raise SystemExit(f"Could not read {path}")
    return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)


def demo_pictures(per_class=400):
    """Noisy grey pictures; the second class also has a bright round spot."""
    random = np.random.default_rng(SEED)
    images, labels = [], []
    for label in (0, 1):
        for _ in range(per_class):
            picture = random.normal(90, 20, (IMAGE_SIZE, IMAGE_SIZE)).clip(0, 255).astype(np.uint8)
            if label == 1:
                centre = tuple(int(v) for v in random.integers(14, IMAGE_SIZE - 14, 2))
                cv2.circle(picture, centre, int(random.integers(5, 10)), int(random.integers(190, 240)), -1)
            images.append(picture)
            labels.append(label)
    return images, np.array(labels)


def folder_pictures():
    images, labels = [], []
    for label, name in enumerate(CLASS_NAMES):
        files = [p for p in sorted((Path(DATA_FOLDER) / name).glob("*")) if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
        if not files:
            raise SystemExit(f"No images found in {DATA_FOLDER}/{name}")
        images += [read_image(p) for p in files]
        labels += [label] * len(files)
    return images, np.array(labels)


def build_model(classes):
    """Use only standard Keras layers: Lambda layers and custom classes will not load."""
    return keras.Sequential(
        [
            keras.layers.Input((IMAGE_SIZE, IMAGE_SIZE, CHANNELS)),
            keras.layers.Conv2D(8, 3, activation="relu"),
            keras.layers.MaxPooling2D(),
            keras.layers.Conv2D(16, 3, activation="relu"),
            keras.layers.MaxPooling2D(),
            keras.layers.Conv2D(32, 3, activation="relu"),
            keras.layers.GlobalMaxPooling2D(),
            keras.layers.Dense(classes, activation="softmax"),  # outputs probabilities
        ]
    )


def write_config():
    config = {
        "framework": "tensorflow",
        "input": {
            "height": IMAGE_SIZE,
            "width": IMAGE_SIZE,
            "channels": CHANNELS,
            "color_mode": "grayscale" if CHANNELS == 1 else "rgb",
        },
        "preprocessing": {"type": "scale"},  # divide by 255
        "output": {"class_names": CLASS_NAMES, "activation": "none"},  # softmax is in the model
    }
    (OUTPUT / "config.json").write_text(json.dumps(config, indent=2), encoding="utf-8")


def main():
    keras.utils.set_random_seed(SEED)
    images, labels = folder_pictures() if DATA_FOLDER else demo_pictures()
    X = np.stack([prepare(image) for image in images]).astype(np.float32)

    # 70% to train, 15% to watch training, 15% only for the final figures. With medical
    # images, split by PATIENT: the same person must not appear in two parts.
    index = np.arange(len(labels))
    train, rest = train_test_split(index, test_size=0.3, random_state=SEED, stratify=labels)
    watch, test = train_test_split(rest, test_size=0.5, random_state=SEED, stratify=labels[rest])

    model = build_model(len(CLASS_NAMES))
    model.compile(optimizer=keras.optimizers.Adam(0.01), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    model.fit(X[train], labels[train], validation_data=(X[watch], labels[watch]), epochs=EPOCHS, batch_size=32, verbose=2)

    probabilities = model.predict(X[test], verbose=0)
    predicted = probabilities.argmax(axis=1)
    metrics = {"accuracy": accuracy_score(labels[test], predicted)}
    if len(CLASS_NAMES) == 2:
        metrics["sensitivity"] = recall_score(labels[test], predicted, pos_label=1)
        metrics["specificity"] = recall_score(labels[test], predicted, pos_label=0)
        metrics["auc_roc"] = roc_auc_score(labels[test], probabilities[:, 1])
    metrics = {k: round(float(v), 4) for k, v in metrics.items()}

    OUTPUT.mkdir(exist_ok=True)
    model.save(OUTPUT / "model.keras")
    write_config()
    (OUTPUT / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    # One picture of each class, to try on the diagnosis page after uploading.
    samples = OUTPUT / "sample_images"
    samples.mkdir(exist_ok=True)
    for label, name in enumerate(CLASS_NAMES):
        picture = images[next(i for i in test if labels[i] == label)]
        if picture.ndim == 3:
            picture = cv2.cvtColor(picture, cv2.COLOR_RGB2BGR)
        cv2.imwrite(str(samples / f"{name}.png"), picture)

    print(f"\nSaved to {OUTPUT}")
    print("Upload these two files: model.keras and config.json")
    print(f"\nFigures for the admin form (test set of {len(test)}; trained on {len(train)}):")
    for key, value in metrics.items():
        print(f"  {key:12} {value}")
    print("\nPictures to try after uploading: output/sample_images/")


if __name__ == "__main__":
    main()

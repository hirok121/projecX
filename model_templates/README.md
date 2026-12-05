# Make a model for DeepMed and upload it

DeepMed accepts two kinds of model. Each upload is **two files**.

| Kind | Reads | Files you upload | Template |
|---|---|---|---|
| Tabular | lab values in a form | `pipeline.pkl` + `config.json` | [tabular/make_tabular_model.py](tabular/make_tabular_model.py) |
| Image (MRI, CT, X-Ray) | one picture | `model.keras` + `config.json` | [image/make_image_model.py](image/make_image_model.py) |

Both templates run as they are, on demo data, so you can try the whole path first and then
put in your own data. **The demo models are for practice only. Do not use them on patients.**

## 1. Set up once

You need Python 3.13 (3.12 also works). From this folder:

Windows (PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS or Linux:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Keep the versions in `requirements.txt`. A model saved with other versions may fail to load
on the server. On Kaggle or Colab, install the same versions before training.

## 2. Tabular model

```bash
python tabular/make_tabular_model.py
python check_model.py tabular/output
```

The first command writes `pipeline.pkl`, `config.json`, `metrics.json` and `inputs.csv` to
`tabular/output/`. The second runs the same test the server runs. It must print `PASSED`.

### Use your own data

Put a CSV file in `data/` and change the **SETTINGS** at the top of the script:

| Setting | Meaning | Example |
|---|---|---|
| `CSV_FILE` | your file | `"data/patients.csv"` |
| `TARGET` | column with the answer | `"diagnosis"` |
| `FEATURES` | input columns, as patients should see them | `["Age", "ALT", "AST"]` |
| `CLASS_NAMES` | name for each answer value | `{0: "Healthy", 1: "Hepatitis"}` |
| `INPUT_INFO` | unit and description per input (optional) | `{"ALT": {"unit": "U/L", "description": "Liver enzyme"}}` |

With two classes, give the disease the larger value (1).

To try another algorithm, change the last step in `build_pipeline()`, for example to
`RandomForestClassifier()`. It must support `predict_proba`.

### Rules the server enforces

- The pipeline must be fitted on a **pandas DataFrame** whose columns match `features`.
- **All preparation goes inside the pipeline** (filling gaps, scaling, encoding). The server
  only has the raw values a person types.
- Inputs must be **numbers**. Turn categories into numbers (for example sex as 0 and 1) and
  say what each number means in the input's description.
- Calculated inputs such as `age_squared` must either be computed inside the pipeline, using
  library classes only, or be typed in by the patient.
- **No custom functions, classes or lambdas** in the pipeline. The server cannot load them.
- A patient must fill in at least half of the inputs, so the pipeline must handle missing
  values (the template's first step does).

### config.json

```json
{
  "features": ["Age", "ALT", "AST"],
  "class_names": {"0": "Healthy", "1": "Hepatitis"},
  "smoke_test": {"input": {"Age": 40, "ALT": 30, "AST": 25}, "expected_class": "Healthy"}
}
```

`smoke_test` is optional. If given, the server predicts that input after upload and
refuses the model if the answer differs.

## 3. Image model

```bash
python image/make_image_model.py
python check_model.py image/output
```

This writes `model.keras`, `config.json`, `metrics.json` and two pictures in
`image/output/sample_images/`. The demo takes under a minute on a normal laptop.

### Use your own pictures

Make one folder per class, with PNG or JPG files:

```
image/data/normal/....png
image/data/abnormal/....png
```

Then set, at the top of the script:

| Setting | Meaning |
|---|---|
| `DATA_FOLDER` | the folder above, for example `"image/data"` |
| `CLASS_NAMES` | the sub-folder names, disease second |
| `IMAGE_SIZE` | pictures are resized to this width and height |
| `CHANNELS` | 1 for grayscale, 3 for colour |
| `EPOCHS` | training rounds |

Real medical images usually need a larger or pre-trained network than the one in the
template. Change `build_model()`, using standard Keras layers only.

### Rules the server enforces

- Use **TensorFlow/Keras** (`.keras` or `.h5`). The code can also read ONNX and PyTorch
  files, but the live server does not have those libraries installed.
- **No `Lambda` layers or custom classes.**
- `config.json` must describe exactly how you prepared the training pictures. If it differs,
  the model still loads but gives wrong answers.
- DICOM files are not supported. Export to PNG or JPG.

### config.json

```json
{
  "framework": "tensorflow",
  "input": {"height": 224, "width": 224, "channels": 3, "color_mode": "rgb"},
  "preprocessing": {"type": "scale"},
  "output": {"class_names": ["normal", "abnormal"], "activation": "none"}
}
```

| Key | Options |
|---|---|
| `color_mode` | `rgb`, `bgr` (only if trained on unconverted OpenCV images), `grayscale` |
| `preprocessing.type` | `scale` (divide by 255), `mean_std` (also needs `mean` and `std`), `z` (per picture), `none` |
| `output.activation` | `none` if the model already outputs probabilities, otherwise `softmax` or `sigmoid` |
| `output.class_names` | in the order of the model's outputs |

## 4. Upload

You need an admin account.

1. Open **Admin → Disease & Models**.
2. If the disease is not listed, press **Add Disease**.
3. Open **Classifiers** and press **Add Classifier**.
4. Fill in the name, disease and data type (**Tabular**, or MRI, CT, X-Ray for pictures).
5. Choose the model file and `config.json`.
6. Tabular only: under **Inputs**, copy the unit, range and description from `inputs.csv`.
   Leave the unit empty if there is none.
7. Under **Performance**, type the figures from `metrics.json` (numbers from 0 to 1).
8. Press **Create classifier**.

The server tests the model. If the test passes, the model is switched on and appears on the
disease page. If it fails, you see the reason and the model stays off: fix it, then edit the
classifier and choose both files again. If you see a time-out message, wait a minute and
refresh the page before trying again, because the upload may have succeeded.

Then run one diagnosis yourself, with a value or picture whose answer you know.

## Report honest figures

- Keep the test data apart. Never tune the model on it.
- Split by **patient**: the same person must not be in both training and test data.
- Enter only figures you measured. Patients see them.
- Reference ranges should be clinical ones where you know them. `inputs.csv` only gives the
  lowest and highest values in your training data.

## Safety

- A `.pkl` file can run code when it is opened. Upload only models you built or trust.
- Never put patient data, names or passwords in a model, `config.json` or Git. The `data/`
  and `output/` folders here are already ignored by Git.

## When something fails

| Message | Likely cause | Fix |
|---|---|---|
| `No pipeline.pkl found` | a model uploaded in the old five-file format | upload it again as one pipeline |
| `config.json needs a "features" list` | key missing | add `features` with the column names |
| `feature names should match` | `features` differs from the training columns | use the same names and order |
| `Can't get attribute ...` | custom function or class in the pipeline | use library classes only |
| `InconsistentVersionWarning` | other scikit-learn version | rebuild with `requirements.txt` |
| `Model returned N outputs but config has M class_names` | class list wrong | list one name per output |
| `Probabilities sum to ... not 1` | model outputs raw scores | set `output.activation` |

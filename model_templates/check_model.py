"""
Check a built model with the same test the server runs after an upload.

    python check_model.py tabular/output
    python check_model.py image/output
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from app.engines import genimgengine  # noqa: E402
from app.engines.validation import smoke_test  # noqa: E402


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1])
    if not (folder / "config.json").exists():
        raise SystemExit(f"No config.json in {folder}")
    tabular = (folder / "pipeline.pkl").exists()

    result = smoke_test(str(folder), "tabular" if tabular else "image")
    if not result["ok"]:
        print("FAILED:", result["error"])
        raise SystemExit(1)
    print("PASSED: the model loads and predicts.")
    print("  test prediction:", result["prediction"], json.dumps({k: round(v, 3) for k, v in result["class_probability"].items()}))
    for warning in result["warnings"]:
        print("  warning:", warning)

    if not tabular:
        model = genimgengine.load_model(str(folder), "check")
        for picture in sorted((folder / "sample_images").glob("*.png")):
            answer = model.predict(str(picture))
            print(f"  {picture.name:14} -> {answer['prediction_class']} ({answer['confidence']:.1%})")


if __name__ == "__main__":
    main()

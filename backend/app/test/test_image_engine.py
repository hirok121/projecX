"""Tests for the pure preprocessing/postprocessing functions of the image engine.

These do not load TensorFlow/PyTorch, so they run fast.
"""

import cv2
import numpy as np
import pytest

from app.engines.genimgengine import read_image, preprocess, postprocess, resolve_layout


def _config(**overrides):
    cfg = {
        "framework": "tensorflow",
        "input": {"height": 4, "width": 4, "channels": 3, "color_mode": "rgb"},
        "preprocessing": {"type": "scale"},
        "output": {"class_names": ["a", "b"]},
    }
    for key, value in overrides.items():
        if isinstance(value, dict) and key in cfg:
            cfg[key] = {**cfg[key], **value}
        else:
            cfg[key] = value
    return cfg


def _pipeline(path, cfg):
    img, max_value = read_image(str(path))
    return preprocess(img, max_value, cfg)


# ---------- reading / colour ----------


def test_color_image_is_converted_from_opencv_bgr_to_rgb(tmp_path):
    path = tmp_path / "red.png"
    red_in_bgr = np.zeros((4, 4, 3), np.uint8)
    red_in_bgr[..., 2] = 255  # OpenCV stores red in the last channel
    cv2.imwrite(str(path), red_in_bgr)

    out = _pipeline(path, _config())

    assert out[0, 0, 0, 0] == pytest.approx(1.0)  # R
    assert out[0, 0, 0, 2] == pytest.approx(0.0)  # B


def test_bgr_color_mode_gives_blue_first(tmp_path):
    path = tmp_path / "red.png"
    red_in_bgr = np.zeros((4, 4, 3), np.uint8)
    red_in_bgr[..., 2] = 255
    cv2.imwrite(str(path), red_in_bgr)

    out = _pipeline(path, _config(input={"color_mode": "bgr"}))

    assert out[0, 0, 0, 0] == pytest.approx(0.0)
    assert out[0, 0, 0, 2] == pytest.approx(1.0)


def test_rgba_png_drops_alpha_instead_of_crashing(tmp_path):
    path = tmp_path / "rgba.png"
    cv2.imwrite(str(path), np.full((4, 4, 4), 255, np.uint8))

    out = _pipeline(path, _config())

    assert out.shape == (1, 4, 4, 3)


def test_uint16_image_is_scaled_by_its_own_max(tmp_path):
    path = tmp_path / "deep.png"
    cv2.imwrite(str(path), np.full((4, 4), 65535, np.uint16))

    out = _pipeline(path, _config())

    assert out.max() == pytest.approx(1.0)


def test_grayscale_image_is_repeated_to_three_channels(tmp_path):
    path = tmp_path / "gray.png"
    cv2.imwrite(str(path), np.full((4, 4), 128, np.uint8))

    out = _pipeline(path, _config())

    assert out.shape == (1, 4, 4, 3)
    assert np.allclose(out[..., 0], out[..., 1])


def test_grayscale_model_gets_single_channel(tmp_path):
    path = tmp_path / "color.png"
    cv2.imwrite(str(path), np.full((4, 4, 3), 128, np.uint8))

    out = _pipeline(path, _config(input={"channels": 1, "color_mode": "grayscale"}))

    assert out.shape == (1, 4, 4, 1)


def test_dicom_is_rejected_with_clear_message(tmp_path):
    path = tmp_path / "scan.dcm"
    path.write_bytes(b"not really dicom")

    with pytest.raises(ValueError, match="DICOM"):
        read_image(str(path))


# ---------- normalization ----------


def test_scale_is_always_applied_even_for_dark_images():
    img = np.ones((4, 4, 3), np.float32)  # max value 1 used to skip scaling

    out = preprocess(img, 255.0, _config())

    assert out.max() == pytest.approx(1 / 255)


def test_mean_std_normalization_uses_given_per_channel_values():
    img = np.full((4, 4, 3), 255, np.float32)
    cfg = _config(
        preprocessing={"type": "mean_std", "mean": [0.5, 0.5, 0.5], "std": [0.25, 0.5, 1.0]}
    )

    out = preprocess(img, 255.0, cfg)

    assert out[0, 0, 0].tolist() == pytest.approx([2.0, 1.0, 0.5])


def test_unknown_preprocessing_type_raises():
    with pytest.raises(ValueError, match="preprocessing"):
        preprocess(np.zeros((4, 4, 3), np.float32), 255.0, _config(preprocessing={"type": "magic"}))


# ---------- layout ----------


def test_nchw_layout_puts_channels_first():
    out = preprocess(np.zeros((4, 4, 3), np.float32), 255.0, _config(input={"layout": "nchw"}))

    assert out.shape == (1, 3, 4, 4)


def test_layout_defaults_depend_on_framework():
    assert resolve_layout(_config()) == "nhwc"
    assert resolve_layout(_config(framework="pytorch")) == "nchw"
    assert resolve_layout(_config(framework="pytorch", input={"layout": "nhwc"})) == "nhwc"


# ---------- output ----------


def test_probabilities_pass_through_by_default():
    probs = postprocess(np.array([0.2, 0.8]), _config())

    assert probs.tolist() == pytest.approx([0.2, 0.8])


def test_softmax_turns_logits_into_probabilities():
    probs = postprocess(np.array([0.0, np.log(3.0)]), _config(output={"activation": "softmax"}))

    assert probs.tolist() == pytest.approx([0.25, 0.75])


def test_single_sigmoid_output_maps_to_two_classes():
    probs = postprocess(np.array([0.0]), _config(output={"activation": "sigmoid"}))

    assert probs.tolist() == pytest.approx([0.5, 0.5])


def test_single_probability_output_maps_to_two_classes():
    probs = postprocess(np.array([0.9]), _config())

    assert probs.tolist() == pytest.approx([0.1, 0.9])


def test_output_size_mismatch_with_class_names_raises():
    cfg = _config(output={"class_names": ["a", "b", "c"]})

    with pytest.raises(ValueError, match="class_names"):
        postprocess(np.array([0.5, 0.5]), cfg)

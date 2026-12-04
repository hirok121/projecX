"""Tests for the in-memory model cache."""

import os

from app.engines.model_cache import ModelCache


class CountingLoader:
    """Stands in for load_model(): records how often a directory is loaded."""

    def __init__(self):
        self.calls = []

    def __call__(self, model_dir, model_name):
        self.calls.append(model_dir)
        return object()


def _model_dir(tmp_path, name):
    d = tmp_path / name
    d.mkdir()
    (d / "model.pkl").write_bytes(b"v1")
    return str(d)


def test_same_directory_is_loaded_only_once(tmp_path):
    loader = CountingLoader()
    cache = ModelCache(loader, max_size=3)
    d = _model_dir(tmp_path, "m1")

    first = cache.get(d, "m1")
    second = cache.get(d, "m1")

    assert first is second
    assert len(loader.calls) == 1


def test_model_is_reloaded_after_its_files_change(tmp_path):
    loader = CountingLoader()
    cache = ModelCache(loader, max_size=3)
    d = _model_dir(tmp_path, "m1")
    first = cache.get(d, "m1")

    model_file = os.path.join(d, "model.pkl")
    with open(model_file, "wb") as f:
        f.write(b"version two")  # new size -> new signature
    second = cache.get(d, "m1")

    assert first is not second
    assert len(loader.calls) == 2


def test_least_recently_used_model_is_evicted(tmp_path):
    loader = CountingLoader()
    cache = ModelCache(loader, max_size=2)
    a, b, c = (_model_dir(tmp_path, n) for n in "abc")

    cache.get(a, "a")
    cache.get(b, "b")
    cache.get(a, "a")  # a is now most recent
    cache.get(c, "c")  # evicts b
    cache.get(a, "a")  # still cached
    cache.get(b, "b")  # reloaded

    assert loader.calls == [a, b, c, b]


def test_failed_load_is_not_cached(tmp_path):
    attempts = []

    def flaky_loader(model_dir, model_name):
        attempts.append(model_dir)
        if len(attempts) == 1:
            raise RuntimeError("disk hiccup")
        return object()

    cache = ModelCache(flaky_loader, max_size=2)
    d = _model_dir(tmp_path, "m1")

    try:
        cache.get(d, "m1")
    except RuntimeError:
        pass
    cache.get(d, "m1")

    assert len(attempts) == 2

"""
In-memory cache of loaded models, so each diagnosis does not reload pickles / .h5 files.

A cached model is reused while the files in its directory are unchanged
(same names, sizes and modification times). Re-uploading model files changes
that signature, so the next request loads the new model automatically.
"""

import os
import threading
from collections import OrderedDict
from typing import Any, Callable, Tuple

from app.engines import gentabengine, genimgengine

Loader = Callable[[str, str], Any]


def _dir_signature(model_dir: str) -> Tuple:
    entries = []
    for name in sorted(os.listdir(model_dir)):
        path = os.path.join(model_dir, name)
        if os.path.isfile(path):
            stat = os.stat(path)
            entries.append((name, stat.st_size, stat.st_mtime_ns))
    return tuple(entries)


class ModelCache:
    """Least-recently-used cache of loaded predictors, keyed by model directory."""

    def __init__(self, loader: Loader, max_size: int = 5):
        self._loader = loader
        self._max_size = max_size
        self._items: "OrderedDict[str, Tuple[Tuple, Any]]" = OrderedDict()
        self._lock = threading.Lock()

    def get(self, model_dir: str, model_name: str) -> Any:
        key = os.path.abspath(model_dir)
        signature = _dir_signature(key)
        with self._lock:
            cached = self._items.get(key)
            if cached is not None and cached[0] == signature:
                self._items.move_to_end(key)
                return cached[1]

            predictor = self._loader(model_dir, model_name)
            self._items[key] = (signature, predictor)
            self._items.move_to_end(key)
            while len(self._items) > self._max_size:
                self._items.popitem(last=False)
            return predictor

    def clear(self):
        with self._lock:
            self._items.clear()


tabular_models = ModelCache(gentabengine.load_model, max_size=10)
# One image model in memory at a time: the free Railway plan gives the backend 512 MB of RAM.
image_models = ModelCache(genimgengine.load_model, max_size=1)

"""Free, local ONNX vision models used by the animate, logos3d and product scenes (CPU only, onnxruntime).

  isnet-general-use     object cut-out (any object, soft edges)      Apache-2.0  https://github.com/xuebinqin/DIS
  realesr-general-x4v3  4x photo upscaler / restorer                 BSD-3       https://github.com/xinntao/Real-ESRGAN
  depth-anything-v2-small  depth from one photo (near/far)           Apache-2.0  https://github.com/DepthAnything/Depth-Anything-V2
                        (only the Small model is Apache-2.0; Base/Large/Giant are non-commercial, never use them)

Files are downloaded once into tools/models/vision/ and checked against a SHA-256 before use.
Each file is checked against a pinned SHA-256 digest, so a corrupted or swapped download is never used.
Run `python vision_models.py` to download everything up front; otherwise it happens the first time a model is needed.
"""
import hashlib
import os
import sys
import urllib.request

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DIR = os.path.join(ROOT, "tools", "models", "vision")

MODELS = {
    "isnet": dict(
        file="isnet-general-use.onnx",
        sha256="60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
        url="https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
    ),
    "esrgan": dict(
        file="realesr-general-x4v3.onnx",
        sha256="1940a93ee08283a0a7286183186357b1688fe9fa8ede74604b424586aaddf112",
        url="https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/c6a971706797c7502945a2b4c4274fce4900d4ab/realesr-general-x4v3.onnx",
    ),
    "depth": dict(
        file="depth-anything-v2-small.onnx",
        sha256="afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c",
        url="https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx",
    ),
}


def _sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def model_path(key):
    """Path to a verified model file, downloading it first if needed. Returns None if it cannot be had."""
    m = MODELS[key]
    path = os.path.join(DIR, m["file"])
    if os.path.exists(path) and _sha256(path) == m["sha256"]:
        return path
    try:
        os.makedirs(DIR, exist_ok=True)
        print(f"downloading {m['file']} ...", flush=True)
        tmp = path + ".part"
        req = urllib.request.Request(m["url"], headers={"User-Agent": "video-studio"})
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
        if _sha256(tmp) != m["sha256"]:
            os.remove(tmp)
            print(f"{m['file']}: checksum mismatch, not using it")
            return None
        os.replace(tmp, path)
        return path
    except Exception as e:  # offline, disk full...: callers fall back to the classic OpenCV path
        print(f"{m['file']} unavailable ({e})")
        return None


_sessions = {}


def session(key):
    if key not in _sessions:
        path = model_path(key)
        if not path:
            _sessions[key] = None
        else:
            import onnxruntime as ort

            so = ort.SessionOptions()
            so.intra_op_num_threads = max(1, (os.cpu_count() or 4) - 1)
            _sessions[key] = ort.InferenceSession(path, so, providers=["CPUExecutionProvider"])
    return _sessions[key]


def cutout_alpha(bgr):
    """ISNet: soft foreground alpha (float 0-1, same size as the input) for the main object in a crop. None if unavailable."""
    import cv2

    s = session("isnet")
    if s is None:
        return None
    h, w = bgr.shape[:2]
    rgb = cv2.cvtColor(cv2.resize(bgr, (1024, 1024), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32)
    rgb = rgb / max(float(rgb.max()), 1e-6)
    rgb = (rgb - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([1.0, 1.0, 1.0], np.float32)
    inp = rgb.transpose(2, 0, 1)[None].astype(np.float32)
    pred = s.run(None, {s.get_inputs()[0].name: inp})[0][0, 0]
    pred = (pred - pred.min()) / max(float(pred.max() - pred.min()), 1e-6)
    return cv2.resize(pred, (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def upscale4x(bgr, tile=192, pad=12):
    """Real-ESRGAN general x4v3, tiled so 16 GB RAM is plenty. Returns a BGR uint8 image 4x larger, or None if unavailable."""
    import cv2

    s = session("esrgan")
    if s is None:
        return None
    name = s.get_inputs()[0].name
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    h, w = rgb.shape[:2]
    padded = np.pad(rgb, ((pad, pad), (pad, pad), (0, 0)), mode="reflect")
    out = np.zeros((h * 4, w * 4, 3), np.float32)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            y1, x1 = min(h, y + tile), min(w, x + tile)
            t = padded[y : y1 + 2 * pad, x : x1 + 2 * pad]
            r = s.run(None, {name: t.transpose(2, 0, 1)[None].astype(np.float32)})[0][0].transpose(1, 2, 0)
            out[y * 4 : y1 * 4, x * 4 : x1 * 4] = r[pad * 4 : pad * 4 + (y1 - y) * 4, pad * 4 : pad * 4 + (x1 - x) * 4]
    return cv2.cvtColor((out.clip(0, 1) * 255.0 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR)


def depth_map(bgr, side=518):
    """Depth Anything V2 Small: relative depth (float 0-1, 1 = nearest), same size as the input. None if unavailable."""
    import cv2

    s = session("depth")
    if s is None:
        return None
    h, w = bgr.shape[:2]
    k = side / max(h, w)
    th, tw = max(14, round(h * k / 14) * 14), max(14, round(w * k / 14) * 14)
    rgb = cv2.cvtColor(cv2.resize(bgr, (tw, th), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    rgb = (rgb - np.array([0.485, 0.456, 0.406], np.float32)) / np.array([0.229, 0.224, 0.225], np.float32)
    pred = s.run(None, {s.get_inputs()[0].name: rgb.transpose(2, 0, 1)[None].astype(np.float32)})[0]
    pred = np.squeeze(pred).astype(np.float32)
    pred = (pred - pred.min()) / max(float(pred.max() - pred.min()), 1e-6)
    return cv2.resize(pred, (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


if __name__ == "__main__":
    ok = all(model_path(k) for k in MODELS)
    print("models ready" if ok else "some models could not be downloaded")
    sys.exit(0 if ok else 1)

"""Original background music with ACE-Step 1.5 (turbo DiT only, no language model), on the CPU or a GPU.
Run with the ACE-Step venv (tools/ace-step/venv), from anywhere:
    python studio/py/music_gen.py <spec.json> <out.wav>
spec = {"style": "upbeat light electronic, warm pads", "bpm": 120, "seconds": 40, "seed": 42}
Writes a 48 kHz stereo WAV (instrumental) and prints "MUSIC <seconds generated> <seconds taken>" on the last line.
The model files live in tools/ace-step/src/checkpoints (see scripts/install-ace-step.ps1). Nothing is downloaded here.
"""
import json
import os
import shutil
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ACE_SRC = os.path.join(ROOT, "tools", "ace-step", "src")

os.environ.setdefault("HF_HUB_OFFLINE", "1")  # use the installed checkpoints only
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
sys.path.insert(0, ACE_SRC)

import torch  # noqa: E402

from acestep.handler import AceStepHandler  # noqa: E402
from acestep.inference import GenerationConfig, GenerationParams, generate_music  # noqa: E402
from acestep.llm_inference import LLMHandler  # noqa: E402

spec = json.load(open(sys.argv[1], encoding="utf-8-sig"))
out = sys.argv[2]
style = str(spec.get("style") or "calm modern background music").strip()
bpm = int(spec.get("bpm") or 110)
seconds = max(10, min(600, int(round(float(spec.get("seconds") or 30)))))
seed = int(spec.get("seed") if spec.get("seed") is not None else 42)

torch.set_num_threads(os.cpu_count() or 4)
device = "cuda" if torch.cuda.is_available() else "cpu"
t0 = time.time()
dit = AceStepHandler()
msg, ok = dit.initialize_service(project_root=ACE_SRC, config_path="acestep-v15-turbo", device=device)
if not ok:
    sys.exit(f"ACE-Step could not start: {msg[:500]}")
print(f"[music] model ready on {device} in {time.time() - t0:.0f}s", flush=True)

params = GenerationParams(
    caption=f"{style}, instrumental, no vocals, steady groove, background music for a video",
    lyrics="[Instrumental]",
    instrumental=True,
    bpm=bpm,
    timesignature="4",
    duration=seconds,
    inference_steps=8,
    seed=seed,
    thinking=False,
    use_cot_metas=False,
    use_cot_caption=False,
    use_cot_language=False,
)
config = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="wav")
tmp = tempfile.mkdtemp(prefix="music-")
try:
    result = generate_music(dit, LLMHandler(), params, config, save_dir=tmp)
    if not result.success or not result.audios:
        sys.exit(f"ACE-Step failed: {result.error}")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    shutil.move(result.audios[0]["path"], out)
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print(f"MUSIC {seconds} {time.time() - t0:.0f}", flush=True)

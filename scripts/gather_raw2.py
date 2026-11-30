"""把图像子任务输出到 artifact 目录的 JPG，按素材名取最新一版，复制到 art/raw2/<name>.jpg。
用法：python3 scripts/gather_raw2.py
"""
import os
import re
import shutil

SRC = "/Users/neo/.gemini/antigravity-cli/brain/60dcaf85-b5e4-4d81-875f-4563a2b623c5"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DST = os.path.join(ROOT, "art", "raw2")
NAMES = (
    [f"npc_{c}_{m}" for c in ("jia", "wang", "shen") for m in ("calm", "guarded", "sweating", "broken")]
    + ["cover_desktop", "cover_mobile", "open_1", "open_2", "open_3"]
    + [f"slot_{i}" for i in range(4)]
    + ["ev_axe", "ev_gate", "ev_edict", "end_truth", "end_official", "end_scapegoat", "end_sealed"]
)
os.makedirs(DST, exist_ok=True)
files = [f for f in os.listdir(SRC) if f.lower().endswith((".jpg", ".png"))]
missing = []
for name in NAMES:
    pat = re.compile(rf"^{re.escape(name)}(_v\d+|_final|_fix\w*)?_\d+\.(jpg|png)$")
    cands = [f for f in files if pat.match(f)]
    if not cands:
        missing.append(name)
        continue
    best = max(cands, key=lambda f: os.path.getmtime(os.path.join(SRC, f)))
    shutil.copy2(os.path.join(SRC, best), os.path.join(DST, f"{name}.jpg"))
    print(f"{name:16s} <- {best}")
print("MISSING:", missing)

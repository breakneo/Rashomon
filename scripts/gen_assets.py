"""
《罗生门》美术资产批量生成脚本（魔搭 API-Inference：Qwen-Image 文生图 + Qwen-Image-Edit 表情编辑）
- 读取 ~/.config/modelscope/token（不落盘到仓库）
- 输出：art/raw/<name>.png + art/raw/manifest.json（含 prompt、模型、来源 URL，供《创作手记》如实标注）
用法：python3 scripts/gen_assets.py [--only name1,name2]
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "raw")
os.makedirs(OUT, exist_ok=True)
MANIFEST = os.path.join(OUT, "manifest.json")
TOKEN = open(os.path.expanduser("~/.config/modelscope/token")).read().strip()
API = "https://api-inference.modelscope.cn/v1"
H = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}

STYLE = (
    "电影剧照质感，写实人像摄影，北宋开宝年间宫廷，暖色烛光主光，冷蓝色雪夜轮廓光，"
    "深暗暖褐色背景带柔和暗角，85mm镜头，浅景深，胸像构图，人物居中，身体正面略侧3/4角度，"
    "目光直视镜头，皮肤纹理细腻真实，无文字，无水印，无边框"
)
SCENE = "电影剧照质感，写实摄影，北宋汴京皇宫，雪夜，暖色烛光与冷蓝雪光对比，细节丰富，无文字，无水印，无边框"

CHARS = {
    "jia": "四十岁北宋晋王府长史文官，清瘦面容，修剪整齐的短须，头戴黑色展脚幞头（帽后两侧伸出细长平直的硬翅），"
           "身穿深赭红色圆领襕袍，领口露出白色中单，眼神精明内敛",
    "wang": "五十岁北宋宫廷内侍宦官，面白无须，脸颊略丰，眉眼谨慎，头戴黑色软脚幞头，身穿墨绿色圆领内侍袍服，双手拢于袖中",
    "shen": "三十岁北宋殿前司禁军校尉，面容刚毅黝黑，短胡茬，头戴铁质兜鍪头盔，身披鱼鳞铁甲与暗红色战袍，肩甲覆有薄雪",
}

KEEP = "保持同一人物的五官、发型、服饰、光线、背景与构图完全不变，只改变面部表情："
MOODS = {
    "guarded": KEEP + "眉头微皱，嘴唇紧抿，下巴微收，眼神戒备审视地盯着镜头",
    "sweating": KEEP + "额头与鬓角渗出细密冷汗珠，眼神慌乱地躲闪看向一侧，嘴角僵硬，神情心虚",
    "broken": KEEP + "面色苍白，眉头紧锁上扬，眼眶泛红，嘴唇微张，冷汗满面，神情崩溃失措",
}

SCENES = {
    "cover_desktop": ("1664x928", "北宋汴京皇宫万岁殿雪夜，重檐歇山顶殿宇，殿门半掩透出暖黄烛光，窗纸上映出两个对坐人影与一柄斧影，"
                      "鹅毛大雪，汉白玉石阶积雪，电影海报构图，画面右侧为殿宇，左侧留出大面积暗部雪夜空间"),
    "cover_mobile": ("928x1664", "北宋汴京皇宫万岁殿雪夜，重檐殿宇位于画面上半部，殿门半掩透出暖黄烛光，窗纸映出人影与斧影，"
                     "鹅毛大雪，画面下半部为空旷积雪石阶与暗部留白，竖版电影海报构图"),
    "open_1": ("1664x928", "雪夜俯瞰汴京宫城远景，层层宫阙覆雪，宫灯点点，大雪纷飞，电影开场航拍镜头"),
    "open_2": ("1664x928", "万岁殿内景，绢面屏风后烛火摇曳，屏风上映出两人对饮、其中一人离席避让的剪影，案上酒盏与一柄玉柄柱斧"),
    "open_3": ("1664x928", "北宋史馆内景深夜，烛台下摊开的空白实录卷宗、毛笔、砚台与一方朱砂官印，窗外飘雪，静物特写"),
    "slot_0": ("1328x1328", "雪夜宫廷长廊，红柱宫灯，一名内侍提灯引路，远处殿门透光"),
    "slot_1": ("1328x1328", "绢面屏风后烛影摇曳的特写，屏风上两个人影，一人起身避让"),
    "slot_2": ("1328x1328", "殿前汉白玉石阶深雪中斜插的一柄玉柄柱斧，周围凌乱的靴印，夜色"),
    "slot_3": ("1328x1328", "东华门宫门夜景，厚重朱漆宫门半闭，禁军持火把值守，铜锁与门钥，大雪"),
    "ev_axe": ("1328x1328", "雪地中一柄玉柄柱斧特写，斧柄上有一抹黑色墨迹，雪面上清晰的斧柄压痕，烛光侧照"),
    "ev_gate": ("1328x1328", "烛光下摊开的古代宫门值守簿册特写，线装册页，毛笔竖排小楷，旁边一把铜门钥"),
    "ev_edict": ("1328x1328", "御案上一张被翻倒酒水浸透晕开墨迹的黄绢诏书残纸特写，旁边倒伏的酒盏，没有印章"),
    "end_truth": ("1664x928", "深夜秘阁中，一位史官将写好的卷宗郑重放入檀木匣，烛光照亮他的手与卷宗，庄重静穆"),
    "end_official": ("1664x928", "雪后初晴的皇宫大殿前广场远景，百官整齐跪拜，朝阳照亮金色殿顶，庄严肃穆"),
    "end_scapegoat": ("1664x928", "雪中宫道，一名宦官被两名禁军押解远去的背影，宫墙高耸，冷蓝色调"),
    "end_sealed": ("1664x928", "积满灰尘的封存卷宗与熄灭冒着青烟的蜡烛，雪光从窗棂斜射进来，冷清寂寥"),
}


def http(method, url, payload=None, extra=None, timeout=40):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers={**H, **(extra or {})}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def submit(payload):
    """提交生成任务；遇到 429 限流按指数退避重试，避免批量任务被整体打回。"""
    delay = 20
    for _ in range(8):
        try:
            return http("POST", f"{API}/images/generations", payload, {"X-ModelScope-Async-Mode": "true"})
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            print(f"[429] backoff {delay}s", flush=True)
            time.sleep(delay)
            delay = min(delay * 2, 180)
    raise RuntimeError("rate limited too many times")


def run_task(payload):
    res = submit(payload)
    tid = res["task_id"]
    for _ in range(90):
        time.sleep(5)
        d = http("GET", f"{API}/tasks/{tid}", extra={"X-ModelScope-Task-Type": "image_generation"})
        st = d.get("task_status")
        if st == "SUCCEED":
            return d["output_images"][0]
        if st == "FAILED":
            raise RuntimeError(f"task failed: {d}")
    raise TimeoutError(tid)


def save(name, url, meta, manifest):
    path = os.path.join(OUT, f"{name}.png")
    urllib.request.urlretrieve(url, path)
    manifest[name] = {**meta, "source_url": url, "file": f"art/raw/{name}.png"}
    json.dump(manifest, open(MANIFEST, "w"), ensure_ascii=False, indent=2)
    print(f"[OK] {name}", flush=True)
    return url


def gen_text(name, size, prompt, manifest):
    payload = {"model": "Qwen/Qwen-Image", "prompt": prompt, "size": size}
    url = run_task(payload)
    return save(name, url, {"model": "Qwen/Qwen-Image", "prompt": prompt, "size": size}, manifest)


def gen_edit(name, base_url, prompt, manifest):
    for model in ("Qwen/Qwen-Image-Edit", "MusePublic/Qwen-Image-Edit"):
        try:
            url = run_task({"model": model, "prompt": prompt, "image_url": base_url})
            return save(name, url, {"model": model, "prompt": prompt, "base": base_url}, manifest)
        except Exception as e:  # 记录后换备选模型
            print(f"[WARN] {name} via {model}: {e}", flush=True)
    raise RuntimeError(f"edit failed for {name}")


def char_pipeline(cid, manifest):
    key = f"npc_{cid}_calm"
    if key in manifest:
        base = manifest[key]["source_url"]
    else:
        base = gen_text(key, "1328x1328", f"{CHARS[cid]}，神情从容镇定。{STYLE}", manifest)
    for mood, p in MOODS.items():
        if f"npc_{cid}_{mood}" in manifest:
            continue
        try:
            gen_edit(f"npc_{cid}_{mood}", base, p, manifest)
        except Exception as e:
            print(f"[FAIL] npc_{cid}_{mood}: {e}", flush=True)


def main():
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    jobs = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for cid in CHARS:
            if only and f"npc_{cid}" not in only:
                continue
            jobs.append(pool.submit(char_pipeline, cid, manifest))
        for name, (size, prompt) in SCENES.items():
            if only and name not in only:
                continue
            if name in manifest:
                continue
            jobs.append(pool.submit(gen_text, name, size, f"{prompt}。{SCENE}", manifest))
        for j in jobs:
            try:
                j.result()
            except Exception as e:
                print(f"[FAIL] {e}", flush=True)
    print("DONE", len(manifest), "assets", flush=True)


if __name__ == "__main__":
    main()

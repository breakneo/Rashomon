---
name: rashomon-case-author
description: 《羅生門》历史公案卷宗制作黄金标准与端到端 SOP（v2.0）。支持官方全量精制、Mod 创作者定制与玩家自拟卷宗（含可插拔大模型配置与图片/语音/音乐自动兜底策略）。在立项、编剧、校验、生成素材或验收《羅生門》任意卷宗时激活。
---

# 《羅生門》卷宗制作黄金标准与 SOP（v2.0）

本 Skill 定义《羅生門》全部卷宗（官方卷宗 / Mod 创作 / 玩家自拟卷宗）的统一质量底线、数学校验模型、可插拔大模型配置接口与降级兜底策略。

---

## 一、模型配置协议（Model Config · 支持灵活指定与更换）

在剧本生成、角色对质、图像绘制、分角色配音与古风配乐环节，**严禁将模型名硬编码死在流程里**，须通过以下配置项按环境或用户 Key 动态注入：

```json
{
  "mode": "official | mod | custom_player",
  "models": {
    "text": {
      "provider": "gemini | modelscope | dashscope | openai-compatible",
      "model": "Qwen/Qwen3.8-Flash-Next",
      "apiKeyEnv": "MODELSCOPE_API_KEY | DASHSCOPE_API_KEY | GEMINI_API_KEY"
    },
    "image": {
      "provider": "gemini | modelscope | dashscope | fallback-pool",
      "model": "imagen / wanx / flux（按 provider 指定）",
      "fallback": "reuse-builtin-asset-pool"
    },
    "tts": {
      "provider": "gemini | dashscope | modelscope | none",
      "model": "gemini-3.1-flash-tts-preview",
      "fallback": "silent"
    },
    "bgm": {
      "provider": "gemini-lyria | fallback-pool",
      "model": "lyria-3-pro-preview",
      "fallback": "reuse-builtin-bgm-by-era-and-weather"
    }
  }
}
```

### 运行模式与兜底策略
| 模式 | 剧本文字 | 美术图片（30–32 张） | 分角色配音（50 条定编） | 专属配乐（BGM） |
| :--- | :--- | :--- | :--- | :--- |
| **`official`（官方精制）** | 人工+旗舰模型精修 | 全量定制生成 + 人工审图零错字 | **强锁 `gemini-3.1-flash-tts-preview`**（原型快验经授权可暂用 `3.8-flash-tts`） | `lyria-3-pro-preview` 60–75s 纯器乐循环 |
| **`mod`（Mod 创作者）** | 指定任意兼容模型 | 可全量定制或部分复用官方素材池 | 可选自填 TTS 模型或留空静默 | 可选定制或按时代复用内置 BGM |
| **`custom_player`（玩家自拟）** | 平台默认模型或玩家自带魔搭/百炼 Key | 若用户 Key 对应平台有生图模型且用户开启则生成，**缺省自动从现有素材池按时代/季节匹配复用** | 若用户 Key 有可用 TTS 则生成，**缺省自动留空静默（绝不降级机械音）** | **缺省按时代与气候自动复用游戏内置 BGM** |

---

## 二、阶段 1 · 选题立项与史实建档规范

每份新卷宗立项（含每日 10:00 公案选题挖掘摘要）须至少齐备以下建档要素：
1. **公案定位**：朝代、精确年号/月份/时段、地点、案名，以及真实历史季节与对应 `weatherTheme`（`snow | blizzard | sleet | rain | autumn-rain | heat-dust | dawn-mist`）。
2. **权威史料（≥ 4 部）**：覆盖正史、编年体、笔记或官方宣诏等不同立场出处，注明核心记载分歧点。
3. **人物三角博弈**：
   - **玩家身份**：史官 / 复勘御史 / 推官等具体职衔；
   - **3 位当堂受审证人**：明确「突破口（软柿子）+ 核心老狐狸 + 持密档摇摆者」三角关系；
   - **3–4 位未提审关联人物**：贯穿案情的关键历史人物小传。
4. **4 项核心疑点草案**与 **路线 B 假改口（2+1）落点设想**。

---

## 三、阶段 2 · 剧本结构与逻辑自洽黄金标准

### 3.1 骨架定编
- `candles = 10`（命中/假改口耗 1 烛，`miss` 耗 2 烛，回头击穿曾圆谎的假口供 **0 烛乘胜追击**）。
- `4 时辰 × 3 证人 = 12 张证词卡`（含 **1 张 `locked: true` 锁档密证**）+ `3 件物证` + `9 条矛盾规则` + `4 项核心疑点`。

### 3.2 路线 B 门控假改口（2+1 原则 + 克制微线索）
- **分配**：常规卷宗 `3` 条假改口跨 2 位角色分配（核心老狐狸 `2` 条 + 另一老练角色 `1` 条），保证**单局 100% 全部可触发**；新手首卷（卷宗壹）可轻量化为 `1+1` 且**严禁挂在 `starterPair` 上**。
- **门控公式**：`guard > breakGuardMax && crack < breakCrackMin`（常规 `45 / 40`，`initialCrack=20` 的老狐狸设 `breakCrackMin=45`）；假改口结算 `crack +15, guard -10`，不解锁真相、不反咬同伙；未破门槛前再点同一旧证判 `bluff_hold` 防原地刷分。
- **微线索红线**：严禁直白写“假口供 / 仍在扯谎 / 需口风 ≤45”；仅通过 ① 无绿色「查实」标签、② 角色仍「从容」口风未跌、③ 暗金微虚边卡面、④ 史官低调眉批四处微线索暗示。

### 3.3 三人防线独立性铁律
- 每位 NPC 的 `confessFacts` 仅保底 **1 个该角色专属核心真相**；
- 锁档密证 `secretUnlockFacts` 强制为 `[]`（被动逼出密档不白送真相，必须亲审）；
- 严禁跨人规则越俎代庖送他人负责的真相；
- **数学验收**：跳过三位证人中的任意一人，均无法集齐 `4/4` 真相；连踩全部假改口陷阱后仍余 `≥ 3` 支烛火无死局。

### 3.4 五结局 100% 真实可达与「疑窦勘破」评级
- **`truth`**：4/4 全真相；与 **疑窦勘破（`usedRuleIds.length / 9`）** 联动评级（高勘破 `≥ 6/9` 评 `甲上`，低勘破速通评 `甲中` 并提示尚有未勘疑窦）。
- **`scapegoat`**：每卷**至少 1 条规则的 `unlockFacts` 必含 `scapegoat` 选项**，确保真实对局玩家可在执笔页勾选。
- **`curved`**：至少 2 条明知真相却改选 `isOfficial` 体面口径。
- **`sealed`**：`truthCount === 0` 或（`doubt >= 2 && truthCount <= 1`）。
- **`partial`**：其余中间态。

### 3.5 逻辑零纰漏八大自检
1. 每条 `pair` 两张卡内容正面强冲突，严禁张冠李戴；
2. 解锁出的密档 `secretSlipId` 必须参与 ≥1 条有效规则，严禁沦为孤儿卡；密档优先配置 2 条不依赖自身密档的反咬解锁通道；
3. 孤儿证词卡控制在 ≤2 张，物证 0 孤儿；
4. 原则上 1 证词卡对应 1 条真改口规则，多改必用 `requiresRules` 定序防穿帮；
5. 允许“本人旧话 × 本人密档”自证自打，但密档正文必须明确戳穿该旧话；
6. 锁档密证在未解锁前严禁暴露 `location`、`present` 或真相剧透词；
7. 全卷人名、官职、年号、时辰、烛火数与史料出处 100% 统一；
8. 每条规则与 `bluff` 均配第三人称 `coreFacts`，由 `validateAiProposal` 拦截模型越权泄密。

---

## 四、阶段 3–4 · 美术、天气、50 条定编语音与 BGM 规范

1. **美术（30–32 张/卷）**：封面 1 + 开场 3 + 时辰 4 + 3 证人×4 表情 12 + 关联人物 3–4 + 物证 3 + 结局 5。严格对齐历史季节光色（盛夏禁画雪夜），四表情同人同服连贯，放大核查牌匾/文书零错别字。
2. **天气特效（`weatherTheme`）**：一卷一天气，首页切卷与开场动画同步响应。
3. **语音（精确 50 条/卷定编）**：
   - `11 初始 + 1 密档 + 9 真改口 + 3 假改口（卡面与过场 1 音 2 用）+ 3 物证 + 9 命中过场 + 3 招供 + 3 miss（locked 复用）+ 3 开场 + 5 结局 = 50`（省略 `briefing` 与 `repeat`，100 RPD/日恰录 2 卷）。
   - 旁白用 `cleanNarrationText`（禁 `extractSpokenText` 防截断），强制时长守卫 `dur >= max(1.2s, chars * 0.13s)`，24kHz 单声道 48kbps MP3 + `loudnorm I=-16`，3 证人与 `Algenib` 旁白声线强区分，发版前必抽听。
4. **BGM**：`lyria-3-pro-preview` 60–75s 古风纯器乐循环（零人声），独立人声总线自动 Ducking。

---

## 五、阶段 5–6 · 自动化验收与发布门禁

1. 必须在独立 worktree 开发，**严禁污染主分支与未发布 WIP**；
2. 必须补齐卷宗单测覆盖：① 全 9 规则无死局、② 单局 3 假改口全触发、③ 跳过任意 1 人不可 4/4、④ 5 结局真实对局可达、⑤ 全量美术键与 50 条语音去重校验；
3. `npm test && npm run build` 退出码均为 `0`，独立本地端口实测所有页面与媒体资源 `HTTP 200`；
4. 经主人试玩拍板后合入干净 `main`，同步双远端（GitHub 无 YAML 头 / 魔搭保留顶部 Docker YAML 头并在 Chrome `Orca-Agent` 窗口触发重新部署），更新 Linear 留档并输出 Superteam Earn Proof of Work 素材。

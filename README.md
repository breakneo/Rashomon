# 羅生門 · Rashomon

[![Play Globally](https://img.shields.io/badge/Play_Online-rashomon.breakneo.cv-0f3d99?style=flat-square)](https://rashomon.breakneo.cv)
[![ModelScope AI Edition](https://img.shields.io/badge/Full_AI_Edition-ModelScope_Studio-4f46e5?style=flat-square)](https://rickren-luoshengmen.ms.show)
[![License: GNU AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue?style=flat-square)](LICENSE)

> *One historical mystery, conflicting sworn accounts. Truth rarely lives on parchment; your brush writes history.*  
> 一桩旧案，各执一词。纸上未必是真相，落笔方成史载。

- **Global Instant-Play Web Edition (All 32 Cases, Zero Login)**: **[https://rashomon.breakneo.cv](https://rashomon.breakneo.cv)**
- **Direct Link to Case I (*Candlelight & Axe* / 《烛影斧声》)**: [https://rashomon.breakneo.cv/?case=zhuying-fusheng](https://rashomon.breakneo.cv/?case=zhuying-fusheng)
- **Full AI Custom-Case Edition (ModelScope Studio)**: [https://rickren-luoshengmen.ms.show](https://rickren-luoshengmen.ms.show) · [魔搭创空间主页](https://www.modelscope.cn/studios/rickren/luoshengmen)
- **Gameplay Video**: [GitHub Releases v1.0.0](https://github.com/breakneo/Rashomon/releases/tag/v1.0.0)

**Rashomon (《羅生門》)** is a historical courtroom cross-examination deduction game built with React, TypeScript, and Vite. Across **32 complete historical cases** spanning four classical categories and five logic tiers, players confront three self-interested witnesses before ten candles burn out — exposing contradictions, triggering witness interjections and same-card revision cascades, unlocking reverse-perspective defense mode, and sealing their own historical chronicle on period-authentic archival scrolls.

**Production Scale**: **32 full cases (Tiers 1–5)** · **1,016 bespoke historical artworks** · **32 original era-specific acoustic BGM tracks** · **1,290+ pre-recorded Chinese character voice lines** (all 24 Tier 1–3 cases 100% voiced) · **Offline 9:16 Dynasty Archival Poster export**.

---

## 三十二卷全阶历史公案（四大门类 × 一至五阶全卷可玩）

每卷均为独立完本史料疑案，支持 `?case=<caseId>` 链接直达开勘：

### 1. 易鼎秘档（8 卷 · 宫闱秘辛与皇权更迭）
- **《烛影斧声》**（`zhuying-fusheng`） · **《景龙毒饼案》**（`jinglong`） · **《红丸案》**（`hongwan`） · **《沙丘之谋》**（`shaqiu-zhimou`）
- **《玄武门密档》**（`xuanwumen`） · **《瀛台暴崩案》**（`yingtai`） · **《甘露之变》**（`ganlu-zhibian`） · **《高平陵洛水盟》**（`gaopingling`）

### 2. 朝堂大狱（8 卷 · 党争冤狱与君臣博弈）
- **《东市斩晁错案》**（`chaocuo`） · **《风波亭狱案》**（`fengboting`） · **《乌台诗案》**（`wutai`） · **《于谦「意欲」案》**（`yuqian`）
- **《诚意伯毒药案》**（`chengyibo-poison`） · **《两淮盐引泄密案》**（`lianghuai-salt`） · **《洪武空印案》**（`kongyin`） · **《江南丁酉科场案》**（`dingyou`）

### 3. 郡县奇冤（8 卷 · 地方断狱与法理交锋）
- **《东海孝妇案》**（`donghai-xiaofu`） · **《同州留狱辨奴案》**（`tongzhou`） · **《山阳查赈毒杀案》**（`shanyang`） · **《镇平顶凶冤案》**（`zhenping`）
- **《长安北阙假太子案》**（`beique`） · **《阿云之狱》**（`ayun`） · **《杨乃武与小白菜》**（`yangnaiwu`） · **《刺马案》**（`cima`）

### 4. 稗官公案（8 卷 · 话本奇案与市井罗生门）
- **《勘皮靴单证二郎神》**（`kanpixue`） · **《十五贯》**（`shiwuguan`） · **《洪福院停棺案》**（`hongfuyuan`） · **《洪洞毒面案》**（`hongdong`）
- **《胭脂绣鞋冤案》**（`yanzhi`） · **《番禺石室七尸案》**（`panyu`） · **《乌盆记》**（`wupenji`） · **《沈小霞相会出师表》**（`shenxiaoxia`）

---

## 核心玩法与工程特性

- **证词时间轴与双卡对照**：三位证人在四个时辰各自立言，配以三件关键物证。选中任意两张卡片同屏对照原话与文言词条释义，桌面端与手机端无缝即点即玩。
- **逻辑优先五阶梯度与口风连锁**：拍案对质戳穿真破绽，迫使证人改口、反咬同伙或交出袖中密档；高阶卷宗引入「老练假改口」与「同卡改口后再生新破绽」连锁反应。
- **三大零增音扩展玩法**：
  1. **易位自辩 · 囚徒博弈**：通关正卷后解锁逆向视角，化身涉案证人直面御史盘问；
  2. **当堂三方插嘴**：每次对质落槌后，其余两方证人按破绽与口风态势实时插嘴嘲讽或补刀；
  3. **每日盲盒悬案**：每日抽取一卷带专属限时附加目标的悬案盲盒，记录连勘天数与战绩徽章。
- **9:16 朝代古籍卷宗离线长图**：按朝代自动落于五大载体（秦汉竹简 / 唐染潢黄麻卷 / 宋宣纸朱丝栏 / 明刑部棉连簿 / 清红格奏折），支持切换完整版与墨涂防剧透版，纯前端 Canvas 导出 2× 高清长图与本卷直达二维码。
- **双轨部署架构**：
  - **纯静态全球秒开版**（[rashomon.breakneo.cv](https://rashomon.breakneo.cv)）：全 32 卷正卷、配音、配乐、画作、易位自辩核心、每日盲盒与 9:16 离线长图 100% 完整可玩，无后端时自动无感降级为确定性本地推演；
  - **完整 AI 自拟公案版**（[rickren-luoshengmen.ms.show](https://rickren-luoshengmen.ms.show)）：额外支持 AI 自拟防死局公案工坊、即兴润色与语音输入。

---

## 本地运行与单卷直达

```bash
npm install
npm run build
PORT=7860 node server/index.mjs
```

- 默认访问：`http://localhost:7860`
- 单卷直达：`http://localhost:7860/?case=zhuying-fusheng`（兼容下划线参数如 `?case=zhuying_fusheng`）
- 零 PII 漏斗复盘看板：`GET /api/metrics/summary`

---

## 史料参考与声明

- **参考典籍**：《史记》《汉书》《三国志》《旧唐书》《新唐书》《资治通鉴》及敦煌写本《常何墓碑》；《宋史》《续湘山野录》《涑水记闻》《续资治通鉴长编》《建炎以来系年要录》《鄂国金佗稡编》《折狱龟鉴》；《明史》《三朝要典》《明实录》《醒世恒言》《喻世明言》与清代《十五贯》传奇；《清史稿》《清实录》《刑案汇览》《聊斋志异》与地方府县档案笔记。
- **声明**：各卷所设“真相”与部分人物细节为基于传世史料与话本的推理演绎，不代表史学定论。

## 开源与版权

本项目源码采用 [GNU AGPL-3.0](LICENSE) 协议开源；原创剧本、美术插画与音视频素材保留作者商业版权，商业闭源授权请联系作者。

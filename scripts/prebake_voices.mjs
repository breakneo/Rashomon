/**
 * 离线预烘焙《烛影斧声》与《十五贯》全部 48 条固定卡片 24kHz Kokoro 静态 MP3
 * 输出至 public/audio/voice/*.mp3 并生成 src/audio/staticVoiceMap.ts 映射表，
 * 已存在且有效的 MP3 自动跳过，仅增量烘焙新增卡片，实现双端 < 80ms 零延迟高清播放。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractSpokenText } from '../server/audioCore.mjs';
import { synthesizeLocalSpeech } from '../server/localTts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'voice');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 卷宗壹《烛影斧声》（24 条）+ 卷宗贰《十五贯》（24 条）= 48 条固定卡片
const ITEMS = [
  // === 卷宗壹《烛影斧声》 ===
  { id: 'slip_j1', npcId: 'jia', text: '“官家（太祖）亲自召晋王入万岁殿饮酒，屏退左右也是官家的意思，王府绝无逾矩。”' },
  { id: 'slip_j2', npcId: 'jia', text: '“屏风后烛影晃动，是官家酒酣托付社稷，晋王惶恐起身推辞罢了。”' },
  { id: 'slip_j3', npcId: 'jia', text: '“亥时二刻，晋王已空手踏雪出东华门回府，从头到尾没碰过那柄柱斧。”' },
  { id: 'slip_j4', npcId: 'jia', text: '“直到子时王继恩来王府叩门，晋王才知道官家驾崩，此前一直在府中。”' },
  { id: 'slip_w1', npcId: 'wang', text: '“老奴守在风雪回廊里，只听见殿里举杯说话，按宫规不敢偷看一眼。”' },
  { id: 'slip_w2', npcId: 'wang', text: '“窗纸上有人影起身避让，接着听见柱斧戳地两声，官家说了句‘好做’。”' },
  { id: 'slip_w3', npcId: 'wang', text: '“娘娘命老奴去请皇子入宫，雪深路滑走错了岔道，老奴就直接去了晋王府。”' },
  { id: 'slip_s1', npcId: 'shen', text: '“戌时三刻卑职在东华门值守，亲眼看见晋王的仪仗被悄悄遣散了大半，只留几名亲随。”' },
  { id: 'slip_s2', npcId: 'shen', text: '“风雪大，听不清殿里说什么。只见太医急急赶来，却被一道死令拦在廊外——那道令是谁下的，卑职不敢说。”' },
  { id: 'slip_s3', npcId: 'shen', text: '“亥时二刻雪地里脚印凌乱，有个满身酒气的高大身影没往宫门走，反而折回了偏殿。”' },
  { id: 'slip_s4', npcId: 'shen', text: '“子时前东华门换防一切照旧，卑职只是按兵部的常规手令办事。”' },
  { id: 'slip_w4_secret', npcId: 'wang', text: '“王府既然把锅甩给老奴，老奴也不瞒了。这是娘娘手谕的残角——娘娘召的是皇子德芳！老奴一出殿门，就被晋王府的亲随拦在雪道上。”' },
  { id: 'rev_jia_axe', npcId: 'jia', text: '“……墨迹确是殿下扶起滑落的柱斧时沾上的，可殿下随手就交给了王继恩收着！斧子落进雪里，该问那老太监。”' },
  { id: 'rev_wang_axe', npcId: 'wang', text: '“老奴从没碰过那柄斧子！老奴从窗缝里看得清清楚楚——是殿下握着柱斧从屏风后出来的。”' },
  { id: 'rev_jia_gate', npcId: 'jia', text: '“门簿没有签押，是因为殿下不胜酒力，亥时二刻在偏殿醒酒，并没有马上出东华门。”' },
  { id: 'rev_jia_shen3', npcId: 'jia', text: '“……沈校尉看见的人影确是殿下。殿下怕官家醒来要人，就折回偏殿歇着了。”' },
  { id: 'rev_wang_edict', npcId: 'wang', text: '“不是走错路！老奴一出殿门就被晋王府的亲随拦住，硬把老奴‘请’到了晋王跟前。”' },
  { id: 'rev_shen_gate', npcId: 'shen', text: '“簿子骗不了人……提前换门钥不是兵部的令，是贾长史派人送来的私令，连拦太医也是同一道令。”' },
  { id: 'rev_jia_shen4', npcId: 'jia', text: '“……王继恩不是来王府叩门，是在偏殿阶下找到殿下的。”' },
  { id: 'rev_jia_gate4', npcId: 'jia', text: '“门簿上没有殿下出宫的记录……殿下子时确实还在宫中。”' },
  { id: 'rev_shen_wang', npcId: 'wang', text: '“老奴……确实看见晋王府的亲随抬手让太医候着，老奴不敢多嘴。”' },
  { id: 'ev_axe', npcId: 'narrator', text: '雪地柱斧印痕。万岁殿檐下的积雪里留有柱斧斧柄的压痕，斧柄上擦出晋王府专用的徽州松烟墨。' },
  { id: 'ev_gate', npcId: 'narrator', text: '东华门更漏簿。宫门值守簿明载：亥时二刻至子时初刻，东华门没有晋王出宫的签押；门钥比惯例早换了半个时辰。' },
  { id: 'ev_edict', npcId: 'narrator', text: '未盖玺印的残诏。御案上一张墨迹未干的残诏，没有盖传国玉玺，写受诏皇子名字的地方恰好被打翻的酒浸透晕开。' },

  // === 卷宗贰《十五贯》 ===
  { id: 'c2_slip_l1', npcId: 'lou', text: '“小人傍晚路过尤家肉铺，听见尤葫芦和苏戌娟吵得不可开交，打那以后可就没再往那条巷子去过。”' },
  { id: 'c2_slip_l2', npcId: 'lou', text: '“亥时起小人一直窝在城隍庙偏殿摇骰子，半步没迈出过庙门，绝不可能去什么尤家肉铺。”' },
  { id: 'c2_slip_l3', npcId: 'lou', text: '“小人输完铜钱就在神龛下抽了支签倒头大睡，手脚干净得很，哪碰过尤家的肉刀和贯钱？”' },
  { id: 'c2_slip_l4', npcId: 'lou', text: '“子时三刻翻本的那几串铜钱，是小人早年藏在床底的私房钱，跟尤家那十五贯八竿子打不着！”' },
  { id: 'c2_slip_u1', npcId: 'su', text: '“官人酒后戏言说那十五贯是卖奴家的身价银，奴家当了真，吓得收拾包袱打算连夜逃回娘家。”' },
  { id: 'c2_slip_u2', npcId: 'su', text: '“亥时出了巷口，半路天黑雨大，恰好遇上卖丝回乡的熊友兰顺路同行，此前奴家与他素不相识。”' },
  { id: 'c2_slip_u3', npcId: 'su', text: '“前审老爷动了大刑，奴家实在熬不过痛，只好照师爷念的供状画了押，说与熊客商合谋卷钱……”' },
  { id: 'c2_slip_z1', npcId: 'zhu', text: '“次日勘验时，尤家前门好好的连半道撬痕都没有，显然是熟人内贼作案，哪来的外贼？”' },
  { id: 'c2_slip_z2', npcId: 'zhu', text: '“在熊友兰包袱里当场搜出整整十五贯铜钱，分文不差，这不是尤家失窃的赃款还能是什么？”' },
  { id: 'c2_slip_z3', npcId: 'zhu', text: '“灶台那把缺口肉刀本就是尤家切肉用的，验过尸便收进了库房，院里泥地再无旁的脚印证物。”' },
  { id: 'c2_slip_z4', npcId: 'zhu', text: '“过于执老爷断案如神，两犯都已画押认罪，城隍庙那边根本没必要大费周章去查。”' },
  { id: 'c2_slip_u4_secret', npcId: 'su', text: '“娄阿鼠血口喷人！奴家忍不了了——当夜奴家慌忙出门忘了插院门栓，刚拐出巷口就听见墙根下有人咳了两声，那嗓音正是隔壁赌徒娄阿鼠！”' },
  { id: 'c2_rev_lou_lot', npcId: 'lou', text: '“……那油腻麻绳和缺口开元通宝确是尤家的钱！可不是小人偷的——是苏戌娟雨夜出逃撞见小人，硬塞给小人的封口钱！”' },
  { id: 'c2_rev_su_lou', npcId: 'su', text: '“奴家出门只带两件换洗衣裳，身无分文哪来的贯钱塞给他？原审画押全是被夹棍逼的，真偷钱杀人的必是娄阿鼠！”' },
  { id: 'c2_rev_zhu_coins', npcId: 'zhu', text: '“……熊友兰袋里的钱确实穿的是商号新麻绳，还多出三十文。当时抓得急，过于执老爷看总数都是十五贯就没细核。”' },
  { id: 'c2_rev_lou_knife', npcId: 'lou', text: '“……小人左脚草鞋底确是磨破了，半夜尿急路过尤家墙根滑了一跤，绝没进过灶房拿刀！”' },
  { id: 'c2_rev_lou_lot2', npcId: 'lou', text: '“账簿记着……小人亥时输光了确实出庙透气去了，回来求了支下下签，可手上沾的是烧香的油，不是肉油！”' },
  { id: 'c2_rev_lou_u4', npcId: 'lou', text: '“……那声咳嗽确是小人！小人听见尤家两口子吵架，本想借俩酒钱，见门虚掩着也没敢进去！”' },
  { id: 'c2_rev_zhu_knife', npcId: 'zhu', text: '“……院墙泥地确有小码草鞋印和一枚香灰铜钱。可过于执老爷说既已搜出十五贯，莫节外生枝，便叫卑职别写入勘验单。”' },
  { id: 'c2_rev_zhu_lot', npcId: 'zhu', text: '“城隍庙的血油下下签和赌坊账簿铁证如山……卑职奉命压案难辞其咎，可那亥时离庙、子时拿油绳贯钱翻本的娄阿鼠才是真凶！”' },
  { id: 'c2_rev_zhu_u4', npcId: 'zhu', text: '“若苏戌娟出门忘了插门栓，前门自然不会有撬痕……先前断定必是内贼，确是过于执老爷太武断了。”' },
  { id: 'c2_ev_coins', npcId: 'narrator', text: '两串贯绳钱袋。熊友兰包袱里的十五贯穿的是客栈洁净新麻绳，附卖丝商号铅印封签，实数十五千零三十文；而尤家失窃的十五贯穿的是肉铺油腻旧麻绳，内有一枚缺口开元通宝。' },
  { id: 'c2_ev_knife', npcId: 'narrator', text: '缺口屠刀与泥鞋印。尤家院墙泥地留有数只左脚缺底的小码草鞋印，泥缝里嵌着一枚沾满城隍庙香灰与暗红血点的铜钱，鞋码短小，绝非高大客商熊友兰所留。' },
  { id: 'c2_ev_lot', npcId: 'narrator', text: '城隍庙签筒与赌坊账簿。城隍庙神龛签筒里搜出一支沾着猪肉油渍与血点的下下签；城南赌坊账簿明载：娄阿鼠亥时已输光典当，子时三刻却突然拿出带油腻旧麻绳的贯钱翻本，其中正夹着缺口开元通宝。' },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsm-voice-'));
const mapEntries = {};
let totalBytes = 0;
let generatedCount = 0;

try {
  for (let i = 0; i < ITEMS.length; i++) {
    const it = ITEMS[i];
    const mp3Path = path.join(OUT_DIR, `${it.id}.mp3`);
    const key = `${it.npcId}:${extractSpokenText(it.text).slice(0, 220)}`;
    if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 2000) {
      const size = fs.statSync(mp3Path).size;
      totalBytes += size;
      mapEntries[key] = `/audio/voice/${it.id}.mp3`;
      continue;
    }
    const t0 = Date.now();
    const res = await synthesizeLocalSpeech({ text: it.text, npcId: it.npcId, mood: 'calm' });
    if (!res.ok) throw new Error(`合成失败 ${it.id}: ${res.reason}`);
    const wavPath = path.join(tmpDir, `${it.id}.wav`);
    fs.writeFileSync(wavPath, res.audioBuffer);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wavPath, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3Path]);
    const size = fs.statSync(mp3Path).size;
    totalBytes += size;
    generatedCount += 1;
    mapEntries[key] = `/audio/voice/${it.id}.mp3`;
    console.log(`[NEW ${generatedCount}] ${it.id}.mp3 (${(size / 1024).toFixed(1)}KB) in ${Date.now() - t0}ms`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const tsContent = `/** 由 scripts/prebake_voices.mjs 生成的 24kHz Kokoro 固定卡片语音映射（零服务端耗时） */\nexport const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(mapEntries, null, 2)};\n`;
fs.writeFileSync(path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts'), tsContent);
console.log(`DONE! Total ${ITEMS.length} MP3s (${generatedCount} newly baked), total ${(totalBytes / 1024).toFixed(1)} KB`);

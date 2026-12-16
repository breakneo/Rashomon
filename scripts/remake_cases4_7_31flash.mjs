/**
 * 《羅生門》全卷宗统一重制为 Gemini 3.1 Flash TTS 断点续录脚本（支持动态发现新卷与新 1→5 阶优先队列）
 *
 * 硬约束：
 * 1. 严格锁定单模型 `gemini-3.1-flash-tts-preview`，严禁降级为其他任何 TTS 模型；
 * 2. 严格按各卷 `difficultyTier` 从新 1 阶 → 新 2 阶 → 新 3 阶 → 新 4 阶 → 新 5 阶推进（自动动态纳入 src/cases/index.ts 新增正卷）；
 * 3. 动态读取 src/cases/index.ts（PLAYABLE_CASES）与 src/audio/staticVoiceMap.ts（单一真相源），自动包含路线 B 假改口（bluff）并跳过已退役的 locked 语音（与 miss 复用）；
 * 4. 每位角色锁定独立声线与导演级表演指令，与 Algenib 低沉评书旁白拉开鲜明区分；
 * 5. 支持断点续录（scripts/.remake_31flash_progress.json）与首次覆写前自动备份旧音；
 * 6. 触发当日 RPD 配额上限（429 PerDay / 连续 429）时精准存盘并退出码 2，等待次日 16:01 UTC+8 自动续录。
 *
 * 用法：
 *   node scripts/remake_cases4_7_31flash.mjs [--dry-run] [--limit N] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { extractSpokenText } from '../server/audioCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PROGRESS_PATH = path.join(ROOT, 'scripts', '.remake_31flash_progress.json');
const BACKUP_DIR = path.join(
  os.homedir(),
  '.gemini/antigravity-cli/brain/60dcaf85-b5e4-4d81-875f-4563a2b623c5/scratch/backup_all7_pre31'
);

export const LOCKED_MODEL = 'gemini-3.1-flash-tts-preview';
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');
const limitIdx = process.argv.indexOf('--limit');
const MAX_CLIPS_THIS_RUN = limitIdx !== -1 ? Number(process.argv[limitIdx + 1]) || Infinity : Infinity;
const casesIdx = process.argv.indexOf('--cases');
const ONLY_CASES =
  casesIdx !== -1 && process.argv[casesIdx + 1]
    ? new Set(
        process.argv[casesIdx + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;
const IS_MAIN = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

const keyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
const API_KEY = process.env.GEMINI_API_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
if (IS_MAIN && !DRY_RUN && !API_KEY) {
  console.error('缺少 ~/.config/gemini/api_key 或环境变量 GEMINI_API_KEY');
  process.exit(1);
}

/** 全卷宗证人 + 1 位旁白声线与演技设定（单角色锁定单声线，彼此及与 Algenib 旁白明显拉开区分） */
export const ROLE_ACTING = {
  narrator: {
    voice: 'Algenib',
    base: 'a deep, gravelly, seasoned elder Chinese classical storyteller and historian narrating in Mandarin Chinese at a natural, unhurried, steady storytelling pace with calm gravitas and clear diction',
    short: 'a deep gravelly elder Chinese classical storyteller speaking natural Mandarin at steady pace',
  },
  // 卷宗壹《烛影斧声》
  jia: {
    voice: 'Zubenelgenubi',
    base: 'a crisp, cool, sharp-tongued 35-year-old Northern Song court strategist man speaking natural Mandarin Chinese with a clear mid-high tenor voice (never deep bass or gravelly)',
    short: 'a crisp cool mid-high tenor Northern Song court strategist man speaking Mandarin',
  },
  wang: {
    voice: 'Puck',
    base: 'a slightly higher-pitched, nervous, obsequious, cautious older male Chinese palace eunuch speaking natural Mandarin Chinese (strictly male voice, never female, never deep bass)',
    short: 'a higher-pitched nervous cautious older male Chinese palace eunuch speaking Mandarin',
  },
  shen: {
    voice: 'Achird',
    base: 'a bright, firm, energetic 28-year-old Northern Song imperial guard officer man speaking natural Mandarin Chinese with a clear crisp youthful tenor voice (never deep or raspy)',
    short: 'a bright firm youthful Northern Song imperial guard officer man speaking Mandarin',
  },
  // 卷宗贰《十五贯》
  lou: {
    voice: 'Sadachbia',
    base: 'a sly, glib, raspy, fast-talking, shifty 35-year-old Ming-dynasty street gambler rogue man speaking natural Mandarin Chinese',
    short: 'a sly raspy Ming-dynasty street gambler rogue man speaking Mandarin',
  },
  su: {
    voice: 'Leda',
    base: 'a youthful, delicate, sorrowful, restrained yet resilient 23-year-old Jiangnan young woman speaking natural Mandarin Chinese',
    short: 'a delicate sorrowful 23-year-old Jiangnan young woman speaking Mandarin',
  },
  zhu: {
    voice: 'Iapetus',
    base: 'a clear, brisk, forthright 38-year-old Ming-dynasty county yamen constable man speaking natural Mandarin Chinese with a clean resonant mid-range voice (never deep bass or gravelly)',
    short: 'a clear brisk forthright mid-range Chinese county constable man speaking Mandarin',
  },
  // 卷宗叁《红丸案》
  li: {
    voice: 'Orus',
    base: 'an ambitious, boastful, slightly sharp-toned, defensively anxious 42-year-old Ming-dynasty minor court official man speaking natural Mandarin Chinese',
    short: 'an ambitious sharp-toned Ming-dynasty minor official man speaking Mandarin',
  },
  cui: {
    voice: 'Puck',
    base: 'a high-pitched, silky, sharp-toned, cunning 56-year-old Ming-dynasty senior palace eunuch speaking natural Mandarin Chinese (light crisp male tenor voice, higher pitch, strictly male, never deep bass)',
    short: 'a high-pitched silky cunning male Ming palace eunuch speaking Mandarin',
  },
  fang: {
    voice: 'Sadaltager',
    base: 'a clean, smooth, refined, articulate 65-year-old Ming-dynasty scholarly elder statesman man speaking natural Mandarin Chinese with a clear mid-pitched polished academic voice (never gruff or gravelly)',
    short: 'a clean refined mid-pitched scholarly elder Ming statesman man speaking Mandarin',
  },
  // 卷宗肆《沙丘之谋》
  zhao: {
    voice: 'Puck',
    base: 'a higher-pitched, silky, sharp-toned, cunning 48-year-old Qin Dynasty senior palace eunuch (strictly male voice, light crisp tenor, sly and menacing, never deep bass and never female)',
    short: 'a higher-pitched silky cunning male Qin palace eunuch speaking crisp Mandarin',
  },
  lisi: {
    voice: 'Sadaltager',
    base: 'a dignified, refined, resonant, authoritative 68-year-old Qin Dynasty Grand Chancellor statesman man with a clear mid-pitched scholarly voice (never gravelly or overly deep bass)',
    short: 'a dignified resonant 68-year-old Qin Grand Chancellor man speaking Mandarin',
  },
  huhai: {
    voice: 'Achird',
    base: 'a bright, youthful, slightly spoiled, impetuous 20-year-old Qin Dynasty young prince man with a clear crisp youthful tenor voice (never old or gravelly)',
    short: 'a bright youthful spoiled 20-year-old Qin prince man speaking Mandarin',
  },
  // 卷宗伍《玄武门密档》
  chang: {
    voice: 'Iapetus',
    base: 'a sharp, restrained, cautious 38-year-old Tang Dynasty imperial gate commander man with a clear firm mid-range military voice (distinct from deep gravelly narrator)',
    short: 'a restrained cautious 38-year-old Tang military commander man speaking Mandarin',
  },
  yuchi: {
    voice: 'Fenrir',
    base: 'a bold, booming, fierce, outspoken 41-year-old Tang Dynasty frontline general warrior man with energetic heroic resonance and blunt battlefield cadence',
    short: 'a bold fierce outspoken 41-year-old Tang general warrior man speaking Mandarin',
  },
  chen: {
    voice: 'Sadaltager',
    base: 'a polished, composed, aristocratic 54-year-old Tang Dynasty senior chancellor statesman man with a smooth scholarly mid-range voice and diplomatic cadence',
    short: 'a composed scholarly 54-year-old Tang senior statesman man speaking Mandarin',
  },
  // 卷宗陆《甘露之变》
  han: {
    voice: 'Achird',
    base: 'a crisp, taut, earnest yet inwardly anxious 42-year-old Tang Dynasty Left Jinwu Guard general man with a clear mid-high military voice',
    short: 'a taut anxious 42-year-old Tang guard general man speaking Mandarin',
  },
  qiu: {
    voice: 'Puck',
    base: 'a cold, higher-pitched, razor-sharp, arrogant 55-year-old Tang Dynasty chief palace eunuch general (strictly male voice, silky sneering tenor, menacing and commanding, never deep bass and never female)',
    short: 'a cold higher-pitched menacing male Tang chief eunuch speaking crisp Mandarin',
  },
  shu: {
    voice: 'Sadaltager',
    base: 'an eloquent, dignified, resolute 45-year-old Tang Dynasty scholar-official chancellor man with a clear bright scholarly voice carrying righteous tension',
    short: 'an eloquent resolute 45-year-old Tang scholar chancellor man speaking Mandarin',
  },
  // 卷宗柒《风波亭狱案》
  wangjun: {
    voice: 'Puck',
    base: 'a glib, shifty, high-strung, opportunistic 38-year-old Song Dynasty junior military officer man with a quick, slightly nasal slick tenor voice (never deep bass)',
    short: 'a glib shifty 38-year-old Song junior military officer man speaking Mandarin',
  },
  moqi: {
    voice: 'Orus',
    base: 'a stern, frosty, calculating, condescending 58-year-old Song Dynasty chief censor inquisitor official man with crisp bureaucratic arrogance and chilly cadence',
    short: 'a stern frosty 58-year-old Song chief inquisitor official man speaking Mandarin',
  },
  zhou: {
    voice: 'Sadaltager',
    base: 'a gentle, weary, conscientious 52-year-old Song Dynasty chief justice scholar official man with a warm restrained mid-range voice heavy with moral conflict',
    short: 'a weary conscientious 52-year-old Song chief justice man speaking Mandarin',
  },
  // 卷宗玖《东海孝妇案》（一阶 · 郡县奇冤）
  chennu: {
    voice: 'Leda',
    base: 'an emotional, sharp-tongued, grieving yet stubborn 30-year-old Western Han dynasty woman plaintiff speaking natural Mandarin Chinese with urgent resentment and clear feminine diction',
    short: 'an emotional grieving stubborn Western Han woman plaintiff speaking Mandarin',
  },
  wangcheng: {
    voice: 'Orus',
    base: 'a stern, defensive, rigid, face-saving 48-year-old Western Han dynasty deputy governor official man speaking natural Mandarin Chinese with bureaucratic gravity',
    short: 'a stern defensive Western Han deputy governor official man speaking Mandarin',
  },
  zhaoyuyuan: {
    voice: 'Sadaltager',
    base: 'a cautious, weary, conscience-troubled 56-year-old Western Han dynasty senior county jail clerk man speaking natural Mandarin Chinese with a restrained seasoned mid-range voice',
    short: 'a cautious weary older Western Han county jail clerk man speaking Mandarin',
  },
  // 卷宗拾《诚意伯毒药案》（二阶 · 朝堂大狱）
  zhouyi: {
    voice: 'Achird',
    base: 'a nervous, earnest, conscientious 36-year-old early Ming dynasty imperial physician man speaking natural Mandarin Chinese with a clear slightly anxious tenor voice',
    short: 'a nervous earnest early Ming imperial physician man speaking Mandarin',
  },
  chenning: {
    voice: 'Puck',
    base: 'a cold, cunning, razor-sharp, ruthless 50-year-old early Ming dynasty senior censor official man speaking natural Mandarin Chinese with a crisp sinister tenor voice (strictly male, never deep bass)',
    short: 'a cold cunning ruthless male early Ming senior censor speaking Mandarin',
  },
  tujie: {
    voice: 'Iapetus',
    base: 'a tense, calculating, wavering 40-year-old early Ming dynasty censor official turning informer, speaking natural Mandarin Chinese with sharp guarded mid-range resonance',
    short: 'a tense calculating early Ming censor informer man speaking Mandarin',
  },
  // 卷宗捌《两淮盐引泄密案》（二阶 · 朝堂大狱）
  pufu: {
    voice: 'Puck',
    base: 'a slick, flustered, sweat-nervous 52-year-old Qing dynasty former salt censor official man speaking natural Mandarin Chinese with a quick higher-pitched evasive male tenor voice',
    short: 'a slick flustered evasive Qing dynasty salt censor official man speaking Mandarin',
  },
  gaoheng: {
    voice: 'Orus',
    base: 'an arrogant, haughty, commanding 49-year-old Qing dynasty imperial kinsman minister man speaking natural Mandarin Chinese with aristocratic disdain and court authority',
    short: 'an arrogant haughty Qing dynasty imperial kinsman minister man speaking Mandarin',
  },
  lujianzeng: {
    voice: 'Sadaltager',
    base: 'a refined, dignified, weary 78-year-old Qing dynasty retired literati elder official man speaking natural Mandarin Chinese with a calm scholarly cultured voice',
    short: 'a refined dignified elder Qing dynasty literati scholar official speaking Mandarin',
  },
  // 《东市斩晁错案》（一阶 · 朝堂大狱）
  douying: {
    voice: 'Iapetus',
    base: 'a clear, resonant, forthright yet deeply regretful 42-year-old Western Han dynasty noble general and palace chamberlain man speaking natural Mandarin Chinese with strong heroic mid-range diction (distinct from gravelly deep narrator)',
    short: 'a resonant forthright regretful Western Han general nobleman man speaking Mandarin',
  },
  yuanang: {
    voice: 'Sadaltager',
    base: 'a smooth, polished, calculating, sly 58-year-old Western Han dynasty veteran court strategist and former chancellor man speaking natural Mandarin Chinese with an articulate poised mid-pitched scholarly voice (never gravelly or bass)',
    short: 'a smooth calculating sly Western Han veteran court strategist man speaking Mandarin',
  },
  zhongweijia: {
    voice: 'Orus',
    base: 'a stern, taut, coldly formal, guardedly anxious 46-year-old Western Han dynasty capital commandant official man speaking natural Mandarin Chinese with crisp rigid legalistic cadence',
    short: 'a stern taut guarded Western Han capital commandant official man speaking Mandarin',
  },
  // 易鼎秘档《景龙毒饼案》（新 1 阶 · 唐景龙四年盛夏大明宫）
  yangjun: {
    voice: 'Puck',
    base: 'a slick, obsequious, flustered, sweat-nervous 39-year-old Tang dynasty imperial kitchen steward official man speaking natural Mandarin Chinese with a slightly higher-pitched agile male tenor voice (strictly male, never deep bass)',
    short: 'a slick flustered nervous Tang dynasty imperial kitchen official man speaking Mandarin',
  },
  zongjinqing: {
    voice: 'Orus',
    base: 'a haughty, cold, calculating, aristocratic 47-year-old Tang dynasty senior court official man speaking natural Mandarin Chinese with crisp imperious authority and sharp disdain',
    short: 'a haughty cold aristocratic Tang dynasty senior court official man speaking Mandarin',
  },
  xutaiyi: {
    voice: 'Sadaltager',
    base: 'a cautious, weary, conscientious 58-year-old Tang dynasty chief imperial physician man speaking natural Mandarin Chinese with a restrained, seasoned, empathetic mid-range scholarly voice',
    short: 'a cautious weary older Tang dynasty chief imperial physician man speaking Mandarin',
  },
  // 《同州留狱辨奴案》（一阶 · 郡县奇冤）
  fumin: {
    voice: 'Iapetus',
    base: 'a weary, anxious, bruised yet honest 48-year-old Northern Song dynasty wealthy Shaanxi rural gentry householder man speaking natural Mandarin Chinese with a trembling earnest mid-range voice (distinct from gravelly deep narrator)',
    short: 'a weary anxious bruised Northern Song wealthy householder man speaking Mandarin',
  },
  lushi: {
    voice: 'Orus',
    base: 'a sharp-tongued, vindictive, arrogant, calculating 52-year-old Northern Song dynasty prefectural judicial recorder official man speaking natural Mandarin Chinese with crisp cold bureaucratic authority and icy cadence',
    short: 'a sharp-tongued arrogant calculating Northern Song judicial official man speaking Mandarin',
  },
  nufu: {
    voice: 'Puck',
    base: 'a slightly higher-pitched, nervous, hesitant, humble yet wavering 54-year-old Northern Song dynasty impoverished peasant father man speaking natural Mandarin Chinese with rustic trembling male tenor voice (strictly male, never deep bass)',
    short: 'a higher-pitched nervous rustic Northern Song peasant father man speaking Mandarin',
  },
  // 稗官公案《勘皮靴单证二郎神》（新 1 阶 · 北宋宣和三年盛夏汴京开封府）
  rangu: {
    voice: 'Puck',
    base: 'a street-smart, glib, anxious, fast-talking 34-year-old Northern Song Bianjing secondhand goods peddler man speaking natural Mandarin Chinese with a light agile higher-pitched male tenor voice (strictly male, never deep bass)',
    short: 'a street-smart glib anxious Northern Song Bianjing peddler man speaking Mandarin',
  },
  sunshentong: {
    voice: 'Orus',
    base: 'a sanctimonious, haughty, sly, smooth-tongued 43-year-old Northern Song Erlang Temple priest official man speaking natural Mandarin Chinese with crisp theatrical gravity masking cold cunning',
    short: 'a sanctimonious sly Northern Song temple priest official man speaking Mandarin',
  },
  zhangpo: {
    voice: 'Leda',
    base: 'a nervous, cautious, worldly yet terrified 52-year-old Northern Song noble household senior maidservant woman speaking natural Mandarin Chinese with clear feminine mature diction and trembling defensiveness',
    short: 'a nervous cautious older Northern Song noble household maidservant woman speaking Mandarin',
  },
  // 郡县奇冤《山阳查赈毒杀案》（新 2 阶 · 清嘉庆十三年隆冬大雪淮安府山阳县）
  lixiang: {
    voice: 'Puck',
    base: 'a nervous, obsequious, shifty, easily panicked 33-year-old Qing dynasty personal manservant man speaking natural Mandarin Chinese with a slightly higher-pitched agile male tenor voice (strictly male, never deep bass)',
    short: 'a nervous shifty panicked Qing dynasty personal manservant man speaking Mandarin',
  },
  wangshenhan: {
    voice: 'Orus',
    base: 'a stern, calculating, ruthless, coldly arrogant 48-year-old Qing dynasty county magistrate official man speaking natural Mandarin Chinese with crisp bureaucratic sharpness and menacing poise',
    short: 'a stern calculating ruthless Qing dynasty county magistrate official man speaking Mandarin',
  },
  wanggu: {
    voice: 'Sadaltager',
    base: 'a dignified, smooth, polished, haughty yet inwardly uneasy 56-year-old Qing dynasty prefectural governor official man speaking natural Mandarin Chinese with authoritative mid-range scholarly diction (never gravelly or bass)',
    short: 'a dignified smooth haughty Qing dynasty prefectural governor official man speaking Mandarin',
  },
  // 朝堂大狱《乌台诗案》（新 2 阶 · 北宋元丰二年湖州秋雨与汴京御史台）
  zhouli: {
    voice: 'Achird',
    base: 'a cautious, flustered, anxious, conscientious 36-year-old Northern Song dynasty traveling censorate clerk man speaking natural Mandarin Chinese with a clear slightly tense mid-high tenor voice (distinct from deep gravelly narrator)',
    short: 'a cautious anxious 36-year-old Northern Song clerk man speaking Mandarin',
  },
  liding: {
    voice: 'Orus',
    base: 'a stern, frosty, calculating, imperious 52-year-old Northern Song dynasty Chief Censor (Yushi Zhongcheng) court inquisitor official man speaking natural Mandarin Chinese with crisp cold bureaucratic gravity and menacing composure',
    short: 'a stern frosty calculating 52-year-old Northern Song Chief Censor official man speaking Mandarin',
  },
  shudan: {
    voice: 'Sadaltager',
    base: 'a sharp-tongued, articulate, ambitious yet inwardly wavering 39-year-old Northern Song dynasty scholar-censor official man speaking natural Mandarin Chinese with a polished clear mid-pitched academic voice masking defensive unease',
    short: 'a sharp articulate wavering 39-year-old Northern Song scholar-censor man speaking Mandarin',
  },
  // 朝堂大狱《于谦「意欲」案》（新 2 阶 · 明 · 天顺元年正月北京雨雪宫城与诏狱）
  linzhen: {
    voice: 'Achird',
    base: 'a cautious, conscientious, quietly anxious 35-year-old Ming dynasty Jinyiwei imperial guard investigator officer man speaking natural Mandarin Chinese with a clear earnest mid-high tenor voice (distinct from deep gravelly narrator)',
    short: 'a cautious anxious 35-year-old Ming Jinyiwei investigator officer man speaking Mandarin',
  },
  xuyouzhen: {
    voice: 'Orus',
    base: 'a shrewd, frostily eloquent, calculating, ruthlessly ambitious 50-year-old Ming dynasty Grand Secretary court statesman man speaking natural Mandarin Chinese with crisp incisive aristocratic authority and veiled menace',
    short: 'a shrewd calculating ruthless 50-year-old Ming Grand Secretary statesman man speaking Mandarin',
  },
  shiheng: {
    voice: 'Fenrir',
    base: 'a boastful, domineering, gruffly proud yet secretly uneasy 51-year-old Ming dynasty veteran military duke general man speaking natural Mandarin Chinese with bold forceful battlefield resonance (distinct from calm scholarly narrator)',
    short: 'a boastful domineering veteran 51-year-old Ming military duke general man speaking Mandarin',
  },
  // 稗官公案《洪福院停棺案》（新 2 阶 · 北宋明道元年春雨东京开封洪福院）
  zhangzhong: {
    voice: 'Iapetus',
    base: 'a weathered, anxious, cautious yet conscientious 57-year-old Northern Song dynasty veteran palace attendant and coffin guard man speaking natural Mandarin Chinese with a clear, steady mid-range voice carrying nervous deference (distinct from gravelly deep narrator)',
    short: 'a weathered anxious Northern Song veteran palace coffin guard man speaking Mandarin',
  },
  luochongxun: {
    voice: 'Puck',
    base: 'a higher-pitched, silky, cunning, sharp-toned 54-year-old Northern Song dynasty senior chief palace eunuch (strictly male voice, crisp sly tenor with courtly arrogance and veiled threat, never deep bass and never female)',
    short: 'a higher-pitched silky cunning Northern Song chief palace eunuch man speaking Mandarin',
  },
  chentaiyi: {
    voice: 'Sadaltager',
    base: 'a refined, cautious, restrained yet upright 52-year-old Northern Song dynasty senior imperial court physician man speaking natural Mandarin Chinese with a clear polished scholarly mid-range voice (never gravelly or deep bass)',
    short: 'a refined cautious Northern Song senior imperial physician man speaking Mandarin',
  },
  // 郡县奇冤《镇平顶凶冤案》（新 2 阶 · 清 · 光绪七年秋河南镇平县衙与开封秋审刑场）
  chengbiao: {
    voice: 'Iapetus',
    base: 'an earnest, rough-hewn, guilt-ridden, nervously hesitant 36-year-old late Qing dynasty provincial escort soldier man speaking natural Mandarin Chinese with a clear sturdy mid-range voice (distinct from deep gravelly narrator)',
    short: 'an earnest guilt-ridden 36-year-old late Qing escort soldier man speaking Mandarin',
  },
  mazhu: {
    voice: 'Orus',
    base: 'a polished, calculating, defensive, coldly articulate 38-year-old late Qing dynasty jinshi scholar county magistrate official man speaking natural Mandarin Chinese with crisp bureaucratic poise and concealed dread',
    short: 'a polished calculating defensive late Qing county magistrate official man speaking Mandarin',
  },
  qiande: {
    voice: 'Puck',
    base: 'a sly, streetwise, shifty, self-preserving 47-year-old late Qing dynasty county chief constable man speaking natural Mandarin Chinese with an agile slightly higher-pitched male tenor voice (strictly male, never deep bass)',
    short: 'a sly streetwise shifty late Qing county chief constable man speaking Mandarin',
  },
  // 稗官公案《洪洞毒面案》（新 2 阶 · 明正德年间山西洪洞县衙与太原府三堂）
  chonggongdao: {
    voice: 'Iapetus',
    base: 'a warm-hearted, weathered, anxious yet conscientious 62-year-old Ming dynasty veteran Shanxi county yamen escort bailiff man speaking natural Mandarin Chinese with an earnest steady mid-range voice carrying rustic deference (distinct from gravelly deep narrator)',
    short: 'a weathered earnest 62-year-old Ming county yamen escort bailiff man speaking Mandarin',
  },
  wangchun: {
    voice: 'Orus',
    base: 'a slick, greedy, pompous, calculating 51-year-old Ming dynasty county magistrate official man speaking natural Mandarin Chinese with crisp bureaucratic smoothness masking cold corruption and vanity',
    short: 'a slick pompous calculating 51-year-old Ming county magistrate official man speaking Mandarin',
  },
  pishi: {
    voice: 'Leda',
    base: 'a sharp-tongued, scheming, shrill-defensive yet secretly guilty 36-year-old Ming dynasty wealthy Shanxi merchant wife woman speaking natural Mandarin Chinese with clear feminine dramatic diction and brittle composure',
    short: 'a sharp-tongued scheming defensive 36-year-old Ming merchant wife woman speaking Mandarin',
  },
  // 易鼎秘档《瀛台暴崩案》（新 3 阶 · 清 · 光绪三十四年十月西苑瀛台涵元殿深秋冷雨）
  xiaodelu: {
    voice: 'Achird',
    base: 'a nervous, trembling, conscience-troubled 22-year-old late Qing dynasty junior palace attendant eunuch man speaking natural Mandarin Chinese with a clear, youthful, slightly anxious high-mid tenor voice (strictly male, never deep bass)',
    short: 'a nervous trembling youthful late Qing junior palace attendant man speaking Mandarin',
  },
  cuiyugui: {
    voice: 'Puck',
    base: 'a cold, silky, menacing, sharp-tongued 52-year-old late Qing dynasty senior chief palace eunuch (strictly male voice, higher-pitched crisp aristocratic tenor with veiled court threat, never deep bass and never female)',
    short: 'a cold silky menacing late Qing senior chief palace eunuch man speaking Mandarin',
  },
  chenbingjun: {
    voice: 'Sadaltager',
    base: 'a refined, cautious, weary yet conscientious 58-year-old late Qing dynasty senior imperial court physician man speaking natural Mandarin Chinese with a polished scholarly mid-range voice (never gravelly or deep bass)',
    short: 'a refined cautious weary older late Qing imperial physician man speaking Mandarin',
  },
  // 郡县奇冤《长安北阙假太子案》（新 3 阶 · 西汉始元五年正月长安未央宫北阙与廷尉诏狱）
  huxianli: {
    voice: 'Sadaltager',
    base: 'a cautious, weathered, deeply fearful yet conscientious 58-year-old Western Han dynasty Hu County census and burial clerk elder man speaking natural Mandarin Chinese with a steady seasoned mid-range scholarly voice (distinct from gravelly deep narrator)',
    short: 'a cautious fearful 58-year-old Western Han county clerk elder man speaking Mandarin',
  },
  chengfangsui: {
    voice: 'Orus',
    base: 'a crafty, silver-tongued, pompously poised yet calculating 40-year-old Western Han dynasty fortune-teller imposter posing as a crown prince, speaking natural Mandarin Chinese with crisp theatrical imperial arrogance masking sly cunning',
    short: 'a crafty pompous calculating 40-year-old Western Han imposter prince man speaking Mandarin',
  },
  sheren: {
    voice: 'Puck',
    base: 'a tense, scheming, higher-pitched, secretly panicked 46-year-old Western Han dynasty former Crown Prince palace attendant man speaking natural Mandarin Chinese with an agile crisp male tenor voice carrying guarded courtly anxiety (strictly male, never deep bass)',
    short: 'a tense scheming higher-pitched 46-year-old Western Han former palace attendant man speaking Mandarin',
  },
  // 郡县奇冤《阿云之狱》（新 3 阶 · 北宋 · 熙宁元年登州府衙与开封审刑院冷雨）
  zhoude: {
    voice: 'Iapetus',
    base: 'a weathered, timid, anxious yet honest-hearted 44-year-old Northern Song Shandong coastal village headman man speaking natural Mandarin Chinese with a rustic earnest mid-range voice (distinct from deep gravelly narrator)',
    short: 'a weathered timid anxious 44-year-old Northern Song village headman man speaking Mandarin',
  },
  liushu: {
    voice: 'Orus',
    base: 'a stern, razor-sharp, dogmatic, calculating 54-year-old Northern Song dynasty Court of Judicial Review judge official man speaking natural Mandarin Chinese with crisp frosty legalistic authority and incisive diction',
    short: 'a stern sharp dogmatic Northern Song high court judge official man speaking Mandarin',
  },
  sunming: {
    voice: 'Sadaltager',
    base: 'a weary, conscientious, conflicted, cautiously articulate 40-year-old Northern Song prefectural judicial clerk official man speaking natural Mandarin Chinese with a refined restrained scholarly mid-range voice (never gravelly or bass)',
    short: 'a weary conscientious conflicted Northern Song prefectural judicial official man speaking Mandarin',
  },
  // 稗官公案《胭脂绣鞋冤案》（新 3 阶 · 清顺治末年山东东昌府衙与学使公署）
  wangshi: {
    voice: 'Leda',
    base: 'a sharp-tongued, gossipy, flustered yet defensive 31-year-old early Qing dynasty Shandong neighborhood housewife woman speaking natural Mandarin Chinese with clear lively feminine diction masking guilty fear of scandal',
    short: 'a gossipy flustered defensive 31-year-old early Qing neighborhood woman speaking Mandarin',
  },
  maoda: {
    voice: 'Fenrir',
    base: 'a coarse, brazen, rough-edged, bullying yet cornered 34-year-old early Qing dynasty Shandong street ruffian and tavern rogue man speaking natural Mandarin Chinese with bold gritty low-mid swagger (distinct from calm scholarly narrator)',
    short: 'a coarse brazen gritty 34-year-old early Qing street ruffian man speaking Mandarin',
  },
  sujie: {
    voice: 'Puck',
    base: 'a slick, frivolous, smooth-talking yet easily rattled 27-year-old early Qing dynasty rakish young licentiate scholar man speaking natural Mandarin Chinese with an agile higher-pitched bright male tenor voice (strictly male, never deep bass)',
    short: 'a slick frivolous easily rattled 27-year-old early Qing rakish scholar man speaking Mandarin',
  },
  // 稗官公案《番禺石室七尸案》（新 3 阶 · 清 · 雍正五年广东番禺潭村秋夜阴雨与广州行署）
  liangzhong: {
    voice: 'Iapetus',
    base: 'a weathered, deeply fearful, trauma-haunted yet honest 56-year-old Qing dynasty Lingnan Cantonese senior family gatekeeper manservant man speaking natural Mandarin Chinese with an earnest trembling mid-range voice (distinct from deep gravelly narrator)',
    short: 'a weathered fearful honest 56-year-old Qing Cantonese old family gatekeeper man speaking Mandarin',
  },
  lingguixing: {
    voice: 'Orus',
    base: 'a smooth, ruthless, aristocratic, calculating 46-year-old Qing dynasty wealthy Lingnan Cantonese rural gentry landlord man speaking natural Mandarin Chinese with crisp cold poise, haughty condescension, and veiled menace',
    short: 'a smooth ruthless calculating 46-year-old Qing wealthy Cantonese landlord man speaking Mandarin',
  },
  cairen: {
    voice: 'Puck',
    base: 'a crafty, obsequious, wary, self-preserving 48-year-old Qing dynasty Panyu County yamen criminal-records clerk man speaking natural Mandarin Chinese with an agile slightly higher-pitched slick male tenor voice masking nervous dread (strictly male, never deep bass)',
    short: 'a crafty wary self-preserving 48-year-old Qing county yamen clerk man speaking Mandarin',
  },
  // 朝堂大狱《洪武空印案》（新 4 阶 · 明 · 洪武十五年暮春南京应天府户部与都察院阴雨）
  ky_xuzhen: {
    voice: 'Achird',
    base: 'a weary, anxious, travel-worn yet earnest 36-year-old early Ming dynasty prefectural fiscal escort official man speaking natural Mandarin Chinese with a clear slightly tense mid-high tenor voice carrying fear of imperial wrath (distinct from gravelly deep narrator)',
    short: 'a weary anxious 36-year-old early Ming prefectural escort official man speaking Mandarin',
  },
  ky_wangde: {
    voice: 'Orus',
    base: 'a cold, calculating, arrogant, bureaucratically guarded 48-year-old early Ming dynasty Ministry of Revenue chief clerk official man speaking natural Mandarin Chinese with crisp imperious composure masking hidden dread',
    short: 'a cold calculating arrogant 48-year-old early Ming Ministry of Revenue official man speaking Mandarin',
  },
  ky_zhengshili: {
    voice: 'Sadaltager',
    base: 'an upright, eloquent, resolute, deeply principled 42-year-old early Ming dynasty Ninghai scholar petitioner man speaking natural Mandarin Chinese with a dignified resonant mid-range scholarly voice heavy with righteous grief (never gravelly bass)',
    short: 'an upright resolute 42-year-old early Ming scholar petitioner man speaking Mandarin',
  },
  // 稗官公案《乌盆记（定远窑主奇冤）》（新 4 阶 · 北宋 · 嘉祐年间深秋定远黑窑与开封府公堂）
  zhangbiegu: {
    voice: 'Iapetus',
    base: 'a weathered, streetwise, humble yet stubbornly shrewd 58-year-old Northern Song dynasty Dingyuan straw-sandal cobbler elder man speaking natural Mandarin Chinese with an earnest rustic mid-range voice carrying lively folk grit (distinct from deep gravelly narrator)',
    short: 'a weathered humble shrewd 58-year-old Northern Song straw-sandal cobbler elder man speaking Mandarin',
  },
  zhaoda: {
    voice: 'Fenrir',
    base: 'a coarse, fierce, brazen, cunning 43-year-old Northern Song dynasty Dingyuan black-pottery kiln owner man speaking natural Mandarin Chinese with bold gritty domineering resonance and slick ruthless swagger (distinct from calm scholarly narrator)',
    short: 'a coarse fierce cunning 43-year-old Northern Song black-kiln owner man speaking Mandarin',
  },
  zhaolishi: {
    voice: 'Leda',
    base: 'a pale, anxious, fearful yet conscience-stricken 40-year-old Northern Song dynasty kiln-keeper wife woman speaking natural Mandarin Chinese with clear trembling mature feminine diction caught between dread of her husband and maternal guilt',
    short: 'an anxious fearful conscience-stricken 40-year-old Northern Song kiln-keeper wife woman speaking Mandarin',
  },
  // 郡县奇冤《杨乃武与小白菜》（新 4 阶 · 清 · 光绪二年腊月京师飞雪海会寺开棺重验与刑部大堂）
  shenxiang: {
    voice: 'Iapetus',
    base: 'a weathered, timid, conscience-troubled, anxious 58-year-old late Qing dynasty Yuhang County veteran coroner man speaking natural Mandarin Chinese with a steady slightly trembling mid-range voice (distinct from gravelly deep narrator)',
    short: 'a weathered timid anxious 58-year-old late Qing county coroner man speaking Mandarin',
  },
  liuxitong: {
    voice: 'Orus',
    base: 'a stern, calculating, haughty, stubbornly defensive 64-year-old late Qing dynasty senior county magistrate official man speaking natural Mandarin Chinese with crisp cold bureaucratic gravity and concealed dread',
    short: 'a stern calculating defensive 64-year-old late Qing county magistrate man speaking Mandarin',
  },
  shencaiquan: {
    voice: 'Puck',
    base: 'a slick, streetwise, obsequious, shifty, self-preserving 45-year-old late Qing dynasty magistrate personal gatekeeper steward man speaking natural Mandarin Chinese with an agile slightly higher-pitched male tenor voice (strictly male, never deep bass)',
    short: 'a slick shifty self-preserving 45-year-old late Qing yamen gatekeeper steward man speaking Mandarin',
  },
  // 稗官公案《沈小霞相会出师表》（新 5 阶 · 明 · 嘉靖三十六年冬保安州风雪驿道与京师顺天府公堂）
  sxx_zhangqian: {
    voice: 'Puck',
    base: 'a slick, streetwise, nervous, shifty 36-year-old Ming dynasty northern frontier yamen escort runner officer man speaking natural Mandarin Chinese with an agile slightly higher-pitched male tenor voice masking guilty fear (strictly male, never deep bass)',
    short: 'a slick nervous shifty 36-year-old Ming yamen escort runner man speaking Mandarin',
  },
  sxx_zhouwenxian: {
    voice: 'Orus',
    base: 'a cold, calculating, frosty, ruthlessly composed 46-year-old Ming dynasty senior governor legal secretary advisor man speaking natural Mandarin Chinese with crisp bureaucratic incisiveness and icy poise',
    short: 'a cold calculating frosty 46-year-old Ming governor legal secretary man speaking Mandarin',
  },
  sxx_jiashi: {
    voice: 'Iapetus',
    base: 'a resolute, calm, chivalrous, deeply principled 40-year-old Ming dynasty former Jinyiwei warrior turned Beijing art-shop swordsman speaking natural Mandarin Chinese with a steady firm resonant mid-range voice (distinct from gravelly deep narrator)',
    short: 'a resolute chivalrous 40-year-old Ming former Jinyiwei swordsman speaking Mandarin',
  },
  // 朝堂大狱《江南丁酉科场案》（新 5 阶 · 清 · 顺治十四年冬江宁贡院与京师刑部雨雪）
  dyk_lucheng: {
    voice: 'Puck',
    base: 'a sly, anxious, cautious, easily rattled 41-year-old early Qing dynasty Nanjing examination hall sealing clerk man speaking natural Mandarin Chinese with an agile slightly higher-pitched tense male tenor voice (strictly male, never deep bass)',
    short: 'a sly anxious easily rattled 41-year-old early Qing examination hall sealing clerk man speaking Mandarin',
  },
  dyk_fangyou: {
    voice: 'Orus',
    base: 'a cold, haughty, calculating, deeply composed 49-year-old early Qing dynasty Hanlin chief provincial examiner official man speaking natural Mandarin Chinese with crisp imperious court gravitas and veiled arrogance',
    short: 'a cold haughty calculating 49-year-old early Qing Hanlin chief examiner official man speaking Mandarin',
  },
  dyk_yechuhuai: {
    voice: 'Sadaltager',
    base: 'a smooth, refined, cautious, inwardly fearful yet self-preserving 44-year-old early Qing dynasty Jiangnan associate examination official man speaking natural Mandarin Chinese with a polished cultured mid-range scholarly voice masking dread (never gravelly bass)',
    short: 'a smooth refined fearful self-preserving 44-year-old early Qing associate examiner official man speaking Mandarin',
  },
  // 易鼎秘档《高平陵洛水盟》（新 5 阶 · 三国曹魏 · 正始十年正月洛阳大雪封津与洛水浮桥）
  gpl_huanfan: {
    voice: 'Sadaltager',
    base: 'a weathered, sharp-minded, impassioned yet bitterly regretful 57-year-old Three Kingdoms Cao Wei dynasty Minister of Finance elder strategist man speaking natural Mandarin Chinese with a dignified seasoned mid-range scholarly voice carrying urgent moral fire (never gravelly bass)',
    short: 'a weathered sharp-minded impassioned 57-year-old Cao Wei elder strategist man speaking Mandarin',
  },
  gpl_chengxi: {
    voice: 'Orus',
    base: 'a cold, calculating, ruthless, deeply composed 50-year-old Three Kingdoms Cao Wei dynasty imperial justice official and Grand Tutor legal strategist man speaking natural Mandarin Chinese with crisp icy aristocratic authority and menacing political poise',
    short: 'a cold calculating ruthless 50-year-old Cao Wei justice official man speaking Mandarin',
  },
  gpl_yindamu: {
    voice: 'Achird',
    base: 'a tense, conscience-tormented, guarded yet fiercely remorseful 36-year-old Three Kingdoms Cao Wei dynasty imperial palace guard colonel man speaking natural Mandarin Chinese with a clear taut mid-high military tenor voice (distinct from gravelly deep narrator)',
    short: 'a tense remorseful 36-year-old Cao Wei palace guard colonel man speaking Mandarin',
  },
  // 郡县奇冤《刺马案》（新 5 阶 · 清 · 同治九年秋江宁两江总督署校场与刑部复审大堂）
  zhangwenxiang: {
    voice: 'Fenrir',
    base: 'a bold, defiant, gritty, razor-nerved 42-year-old late Qing dynasty veteran mercenary fugitive assassin man speaking natural Mandarin Chinese with fearless rough-edged resonance and wry cold composure (distinct from calm scholarly narrator)',
    short: 'a bold defiant gritty 42-year-old late Qing veteran assassin man speaking Mandarin',
  },
  yujisan: {
    voice: 'Orus',
    base: 'a stern, calculating, hardened, defensively commanding 50-year-old late Qing dynasty senior provincial military guard commander officer man speaking natural Mandarin Chinese with crisp authoritative military cadence and concealed dread',
    short: 'a stern calculating 50-year-old late Qing military guard commander man speaking Mandarin',
  },
  caowanchun: {
    voice: 'Sadaltager',
    base: 'a smooth, refined, calculating, silkily polite yet guarded 47-year-old late Qing dynasty provincial military-supply and likin tax bureau commissioner official man speaking natural Mandarin Chinese with a polished mid-range scholarly voice masking sharp political cunning (never gravelly or bass)',
    short: 'a smooth calculating 47-year-old late Qing provincial tax commissioner man speaking Mandarin',
  },
};

const MOOD_HINTS = {
  card: 'speaking natural Mandarin Chinese with classical historical drama cadence and clear diction at a normal pace',
  narrator: 'speaking natural Mandarin Chinese at a steady unhurried classical storyteller pace (never rushed)',
  hit: 'speaking Mandarin Chinese flustered, startled, defensively making excuses or sharply counter-accusing',
  bluff: 'speaking Mandarin Chinese coolly, evasively, trying to gloss over the flaw with plausible-sounding sophistry and subtle tension',
  confess: 'speaking Mandarin Chinese emotionally shaken, trembling, finally confessing the truth with dramatic weight',
  miss: 'speaking Mandarin Chinese composed, mildly sarcastic or dismissive, brushing off the accusation',
};

/** 7 卷宗 miss 固定过场台词（locked 已统一复用 miss MP3，不再单独录制） */
const EXTRA_CUTSCENE_LINES = {
  'zhuying-fusheng': {
    miss: {
      jia: '“这两件事风马牛不相及，史官大人莫不是把卷宗拿串了行？”',
      wang: '“大人息怒，这两件事实在扯不到一处，老奴真不知从何答起。”',
      shen: '“这两处并不冲突，卑职值守公干一向清白，大人再细勘罢。”',
    },
  },
  shiwuguan: {
    miss: {
      lou: '“哎哟老爷，这两桩事驴唇不对马嘴，可别平白冤枉小人哪！”',
      su: '“大人，这两件事并无矛盾，民女实在不知如何辩解。”',
      zhu: '“推官大人，这两处证物搭不上界，旧卷并无疏漏。”',
    },
  },
  hongwan: {
    miss: {
      li: '“御史大人明察，这两件事各归各处，下官献丸一番忠心，实在扯不上干系。”',
      cui: '“御史莫不是拿错了档册？这两桩事风马牛不相及，咱家可接不上这茬。”',
      fang: '“御史多虑了，这两处并无抵牾，内阁行事一向循礼守制，还请再详勘。”',
    },
  },
  'shaqiu-zhimou': {
    miss: {
      zhao: '“史官大人拿这两桩不相干的旧事来问，莫不是暑热昏了头？奴才可接不上这茬。”',
      lisi: '“这两处各守秦制、并无抵牾，史官既勘国史，还请拿真凭实据来问。”',
      huhai: '“这两件事八竿子打不着！本公子奉父皇遗命继统，岂容你这史官胡乱攀扯！”',
    },
  },
  xuanwumen: {
    miss: {
      chang: '“史官明鉴，这两桩事风马牛不相及，末将值守北门一向按军令行事，实在扯不到一处。”',
      yuchi: '“哈哈，史官拿这两件八竿子打不着的东西来问俺，莫不是翻错了卷宗？”',
      chen: '“起居舍人多虑了，这两处记载各不相干，老臣实不知从何答起，还请再详勘。”',
    },
  },
  'ganlu-zhibian': {
    miss: {
      han: '“史官大人莫要牵强附会，这两桩事风马牛不相及，下官值守仗院一向循规蹈矩。”',
      qiu: '“哈哈，史官大人怕是熬夜看花眼了，这两件东西搭不上半点干系，别拿来糊弄咱家。”',
      shu: '“这两处并无抵牾，起居舍人还是把心思花在查清北司劫驾屠戮的铁证上吧。”',
    },
  },
  fengboting: {
    miss: {
      wangjun: '“御史大人莫拿这两桩不相干的事吓唬末将，军营与公堂各归各处，实在扯不到一块儿！”',
      moqi: '“这两份案卷毫无抵牾，御史大人莫非是拿错了档册，还请循律细勘。”',
      zhou: '“大人明鉴，这两处并无矛盾，下官实在不知该从何答起。”',
    },
  },
  'donghai-xiaofu': {
    miss: {
      chennu: '“青天大老爷，这两桩事风马牛不相及，民妇只求重审母冤，实在答不上来。”',
      wangcheng: '“廷尉大人，这两处案卷各不相干，本官前审一切按汉律行事，并无疏漏。”',
      zhaoyuyuan: '“大人明鉴，这两件事搭不上界，小吏只知照簿行事，不敢妄言。”',
    },
  },
  'chengyibo-poison': {
    miss: {
      zhouyi: '“大人息怒，这两件事风马牛不相及，下官行医诊脉向来谨慎，实在不知从何答起。”',
      chenning: '“这两处并无半分抵牾，大人莫要拿不相干的旧档牵强附会。”',
      tujie: '“大人明察，这两桩事扯不到一处，下官首告胡党句句属实，还请详勘他证。”',
    },
  },
  'lianghuai-salt': {
    miss: {
      pufu: '“章京大人明鉴，这两件事风马牛不相及，盐务旧账繁杂，下官实在接不上这茬。”',
      gaoheng: '“笑话！这两桩事八竿子打不着，章京大人莫非连差务档册都拿串了行？”',
      lujianzeng: '“大人多虑了，这两处并无抵牾，老夫致仕归乡已久，还请另寻实据。”',
    },
  },
  chaocuo: {
    miss: {
      douying: '“太史令明察，这两桩事风马牛不相及，本将实在不知从何答起，还请再细勘卷宗。”',
      yuanang: '“哈哈，太史令莫非寒夜翻简看花了眼？这两处各不相干、毫无抵牾，老臣可接不上这茬。”',
      zhongweijia: '“这两处记载各归各处、并无矛盾，太史令既修国史，还请凭实据相询。”',
    },
  },
  jinglong: {
    miss: {
      yangjun: '“起居舍人明鉴，这两桩事风马牛不相及，尚食局备膳与朝堂旧事扯不到一处啊！”',
      zongjinqing: '“笑话！这两处案卷毫无抵牾，史官大人莫非拿串了卷宗？还请拿真凭实据来问！”',
      xutaiyi: '“大人明鉴，这两件事并无矛盾，下官只知依脉案实录呈报，实在答不上来。”',
    },
  },
  tongzhou: {
    miss: {
      fumin: '“钱推官青天大老爷，这两桩事扯不到一块儿，草民实在不知该怎么回话啊。”',
      lushi: '“笑话！钱推官莫非留狱留昏了头？这两处各不相干、毫无抵牾，下官可接不上这茬。”',
      nufu: '“青天老爷明鉴，这两件事风马牛不相及，小人一个庄稼汉实在答不上来。”',
    },
  },
  kanpixue: {
    miss: {
      rangu: '“哎哟王观察，这两桩事驴唇不对马嘴，小人一个跑街旧货郎实在接不上这茬啊！”',
      sunshentong: '“笑话！这两处风马牛不相及，王观察莫非盛夏勘案昏了头，休拿不相干的物事亵渎神明！”',
      zhangpo: '“大人明鉴，这两件事各不相干，老身一个深宅管事婆实在不知从何答起！”',
    },
  },
  shanyang: {
    miss: {
      lixiang: '“钦差大人饶命，这两桩事驴唇不对马嘴，小人一个下人实在答不上来啊！”',
      wangshenhan: '“笑话！钦差大人莫非雪夜翻卷看花了眼？这两处各不相干、毫无抵牾，卑职可接不上这茬。”',
      wanggu: '“朱按察使多虑了，这两处公文风马牛不相及，本府实不知从何答起，还请另寻实据。”',
    },
  },
  wutai: {
    miss: {
      zhouli: '“知制诰大人明鉴，这两桩事风马牛不相及，卑职一个小吏只管封箱勘合，实在答不上来啊！”',
      liding: '“笑话！这两处案卷毫无抵牾，钦差大人莫非寒雨夜翻卷看串了行？御史台按律办案，休拿不相干的旧纸来问！”',
      shudan: '“大人多虑了，这两件事各归各处、并无矛盾，下官据实摘笺，实在不知从何答起。”',
    },
  },
  yuqian: {
    miss: {
      linzhen: '“左副都御史大人明鉴，这两桩事风马牛不相及，卑职只管奉旨查抄点册，实在答不上来啊！”',
      xuyouzhen: '“笑话！这两处卷宗毫无抵牾，大人莫非雪夜翻档看花了眼？内阁与三法司按律定谳，休拿不相干的旧纸来问！”',
      shiheng: '“哈哈，这两件事八竿子打不着！本公带兵定策护驾，可接不上大人这等牵强附会的话茬！”',
    },
  },
  hongfuyuan: {
    miss: {
      zhangzhong: '“御史大人明鉴，这两桩事风马牛不相及，小的一个守棺老卒实在接不上这茬啊！”',
      luochongxun: '“笑话！御史中丞莫非春雨寒夜翻档看花了眼？这两处宫闱旧事毫无抵牾，咱家可搭不上话。”',
      chentaiyi: '“大人多虑了，这两件事各归各处、并无矛盾，下官只知诊脉配药，实不知从何答起。”',
    },
  },
  zhenping: {
    miss: {
      chengbiao: '“赵主事大人明鉴，这两桩事风马牛不相及，小人只管照牌押解当差，实在答不上来啊！”',
      mazhu: '“笑话！这两处卷宗毫无抵牾，赵大人莫非秋雨夜翻卷看串了行？镇平初审俱按大清律例具详，休拿不相干的旧纸来问！”',
      qiande: '“嘿，赵大人您可别拿这两件八竿子打不着的事吓唬小的，捕房当差有规矩，小的可接不上这茬！”',
    },
  },
  hongdong: {
    miss: {
      chonggongdao: '“青天大老爷明鉴，这两桩事驴唇不对马嘴，老汉一个押解老差役实在接不上这茬啊！”',
      wangchun: '“笑话！佥事大人莫非晨雾寒堂翻卷看花了眼？这两处洪洞旧案毫无抵牾，本县可搭不上话。”',
      pishi: '“大老爷做主啊，这两件事风马牛不相及，民妇一个深闺妇道人家实在不知从何答起！”',
    },
  },
  yingtai: {
    miss: {
      xiaodelu: '“史官大人饶命，这两桩事风马牛不相及，小的只管在暖阁外间添炭传膳，实在答不上来啊！”',
      cuiyugui: '“笑话！这两处宫禁旧事毫无抵牾，史官大人莫非秋雨夜翻档看花了眼？西苑门户规矩森严，咱家可接不上这茬！”',
      chenbingjun: '“大人多虑了，这两处记载各不相干、并无矛盾，微臣只知依脉开方，实不知从何答起。”',
    },
  },
  beique: {
    miss: {
      huxianli: '“京兆尹大人明鉴，这两桩事风马牛不相及，小吏一个湖县核籍老官实在不知从何答起啊！”',
      chengfangsui: '“笑话！隽京兆莫非雪夜翻简看花了眼？这两处各不相干、毫无抵牾，岂能拿来质问孤！”',
      sheren: '“大人多虑了，这两件事各归各处、并无矛盾，小人一个退隐旧属实在接不上这茬。”',
    },
  },
  ayun: {
    miss: {
      zhoude: '“详断官大人饶命，这两桩事风马牛不相及，小的一个登州乡里正实在答不上来啊！”',
      liushu: '“笑话！这两处卷宗毫无抵牾，详断官莫非寒雨夜翻律看串了行？审刑院按《宋刑统》断狱，休拿不相干的旧纸来问！”',
      sunming: '“大人多虑了，这两处记载各归各处、并无矛盾，下官只管照卷录供，实不知从何答起。”',
    },
  },
  yanzhi: {
    miss: {
      wangshi: '“学使大人明鉴，这两桩事驴唇不对马嘴，民妇一个守本分的邻家妇人实在不知从何答起啊！”',
      maoda: '“笑话！施学使莫非晨雾过堂看花了眼？这两处风马牛不相及，拿来盘问我一个穷汉可搭不上话！”',
      sujie: '“宗师大人多虑了，这两处说法各归各处、毫无抵牾，学生实在不知从何辩起。”',
    },
  },
  panyu: {
    miss: {
      liangzhong: '“钦差青天大老爷饶命，这两桩事风马牛不相及，老奴一个看门下人实在答不上来啊！”',
      lingguixing: '“笑话！钦差大人莫非秋雨夜翻卷看串了行？这两处各不相干、毫无抵牾，休拿不相干的旧纸来攀扯草民！”',
      cairen: '“大人多虑了，这两处公文各归各处、并无矛盾，小吏只管照例录档，实在不知从何答起。”',
    },
  },
  kongyin: {
    miss: {
      ky_xuzhen: '“御史青天大老爷明鉴，这两桩事风马牛不相及，下官一个远道解册佐官实在答不上来啊！”',
      ky_wangde: '“笑话！这两处案卷毫无抵牾，御史大人莫非春雨夜翻簿看串了行？户部核册自有法度，休拿不相干的旧纸来问！”',
      ky_zhengshili: '“御史明鉴，这两处各归各处、并无矛盾，草民唯凭国法情理直陈，实不知从何答起。”',
    },
  },
  wupenji: {
    miss: {
      zhangbiegu: '“青天推官大老爷饶命，这两桩事驴唇不对马嘴，小老儿一个编草鞋的实在接不上这茬啊！”',
      zhaoda: '“笑话！推官大人莫非秋雨夜审案看花了眼？这两处风马牛不相及、毫无抵牾，休拿不相干的物事平白栽赃我定远窑场！”',
      zhaolishi: '“推官大人明鉴，这两件事各归各处、并无矛盾，民妇一个灶下妇道人家实在不知从何答起啊！”',
    },
  },
  yangnaiwu: {
    miss: {
      shenxiang: '“刑部青天大老爷明鉴，这两桩事风马牛不相及，小的一个县衙老仵作实在答不上来啊！”',
      liuxitong: '“笑话！刑部大人莫非雪夜翻卷看串了行？这两处余杭旧卷各不相干、毫无抵牾，本县可接不上这茬！”',
      shencaiquan: '“哎哟刑部老爷，这两件事八竿子打不着，小的一个跑腿门丁实在不知从何答起！”',
    },
  },
  shenxiaoxia: {
    miss: {
      sxx_zhangqian: '“御史青天大老爷明鉴，这两桩事驴唇不对马嘴，小的只管押解当差实在接不上这茬啊！”',
      sxx_zhouwenxian: '“笑话！御史大人莫非雪夜翻档看串了行？这两处宣大旧卷各不相干、毫无抵牾，休拿不相干的旧纸来问！”',
      sxx_jiashi: '“御史大人多虑了，这两件事各归各处、并无矛盾，草民一个宣武门卖画布衣实在不知从何答起。”',
    },
  },
  dingyou: {
    miss: {
      dyk_lucheng: '刑部青天老爷明鉴，这两桩事风马牛不相及，卑职一个弥封小吏实在答不上来啊！',
      dyk_fangyou: '笑话！这两处卷宗毫无抵牾，郎中大人莫非岁暮雪夜翻档看串了行？江南贡院锁院自有规制，休拿不相干的旧纸来问！',
      dyk_yechuhuai: '刑部大人多虑了，这两处各归各处、并无矛盾，下官只知依朱卷文气荐举，实在不知从何答起。',
    },
  },
  gaopingling: {
    miss: {
      gpl_huanfan: '兰台史官明鉴，这两桩事风马牛不相及，老夫一个待罪之身实在不知从何答起！',
      gpl_chengxi: '笑话！这两处简牍毫无抵牾，兰台史官莫非雪夜勘卷看串了行？太傅府与廷尉按魏律行事，休拿不相干的旧简来问！',
      gpl_yindamu: '史官大人明察，这两件事各归各处、并无矛盾，下官实在答不上来。',
    },
  },
  cima: {
    miss: {
      zhangwenxiang: '哈哈，钦差大人拿这两件八竿子打不着的事问我，莫不是秋雨夜翻卷看花了眼？我张文祥只认刺马，别扯旁人！',
      yujisan: '笑话！这两处卷宗风马牛不相及、毫无抵牾，钦差大人既审军政重案，还请拿真凭实据来问！',
      caowanchun: '钦差大人多虑了，这两桩公事各归各处、并无矛盾，下官只管厘金账目，实在不知从何答起。',
    },
  },
};

export const CASE_VOICE_PREFIX = {
  'donghai-xiaofu': 'c9',
  'chengyibo-poison': 'c10',
  'lianghuai-salt': 'c8',
  chaocuo: 'chaocuo',
  jinglong: 'jl',
  tongzhou: 'tongzhou',
  kanpixue: 'kpx',
  shanyang: 'sy',
  wutai: 'wt',
  yuqian: 'yq',
  hongfuyuan: 'hfy',
  zhenping: 'zp',
  hongdong: 'hd',
  yingtai: 'yt',
  beique: 'bq',
  ayun: 'ay',
  yanzhi: 'yz',
  panyu: 'py',
  kongyin: 'ky',
  wupenji: 'wpj',
  yangnaiwu: 'ynw',
  shenxiaoxia: 'sxx',
  dingyou: 'dyk',
  gaopingling: 'gpl',
  cima: 'cm',
};

/** 各阶内既有卷宗既定补录顺位（新 1→5 阶优先队列；未来新增卷宗自动按难度阶梯落位并按朝代纪年/ID 稳定排序） */
export const PREFERRED_TIER_ORDER = [
  // 新 1 阶
  'zhuying-fusheng',
  'shiwuguan',
  'fengboting',
  'donghai-xiaofu',
  'jinglong',
  'chaocuo',
  'tongzhou',
  // 新 2 阶
  'hongwan',
  'shaqiu-zhimou',
  // 新 3 阶
  'xuanwumen',
  'chengyibo-poison',
  'lianghuai-salt',
  // 新 4 阶
  'ganlu-zhibian',
];

const FALLBACK_ACTING_POOL = [
  {
    voice: 'Achird',
    base: 'a clear, earnest, slightly guarded Chinese historical court witness speaking natural Mandarin Chinese with a clean mid-high voice',
    short: 'a clear earnest Chinese historical witness speaking Mandarin',
  },
  {
    voice: 'Orus',
    base: 'a stern, calculating, authoritative Chinese historical court official speaking natural Mandarin Chinese with crisp composed diction',
    short: 'a stern calculating Chinese historical court official speaking Mandarin',
  },
  {
    voice: 'Sadaltager',
    base: 'a cautious, seasoned, conscientious elder Chinese historical court witness speaking natural Mandarin Chinese with a steady scholarly voice',
    short: 'a cautious seasoned elder Chinese historical witness speaking Mandarin',
  },
];

export function resolveRoleActing(npcId, npcIndex = 0) {
  if (ROLE_ACTING[npcId]) return ROLE_ACTING[npcId];
  return FALLBACK_ACTING_POOL[Math.abs(npcIndex) % FALLBACK_ACTING_POOL.length];
}

/** 严格按新 1 阶 → 新 2 阶 → 新 3 阶 → 新 4 阶 → 新 5 阶排序；同阶内优先保持既定顺位，新增卷宗按朝代纪年/ID 稳定续排 */
export function orderCasesForTtsQueue(cases) {
  const rankMap = new Map(PREFERRED_TIER_ORDER.map((id, idx) => [id, idx]));
  return [...cases].sort((a, b) => {
    const ta = a.difficultyTier ?? 1;
    const tb = b.difficultyTier ?? 1;
    if (ta !== tb) return ta - tb;
    const ra = rankMap.has(a.id) ? rankMap.get(a.id) : Number.MAX_SAFE_INTEGER;
    const rb = rankMap.has(b.id) ? rankMap.get(b.id) : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    const ya = typeof a.eraYear === 'number' ? a.eraYear : 0;
    const yb = typeof b.eraYear === 'number' ? b.eraYear : 0;
    if (ya !== yb) return ya - yb;
    return String(a.id).localeCompare(String(b.id));
  });
}

/** 通过 esbuild 实时动态加载 src/cases/index.ts 全部已上线正卷与静态语音映射（单一真相源） */
async function loadGameData() {
  const tmpBundle = path.join(os.tmpdir(), `rashomon_bundle_${process.pid}.mjs`);
  esbuild.buildSync({
    stdin: {
      contents: `
        export { PLAYABLE_CASES, ALL_CASE_CATALOG } from './src/cases/index.ts';
        export { STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP } from './src/audio/staticVoiceMap.ts';
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: tmpBundle,
  });
  try {
    return await import(pathToFileURL(tmpBundle).href);
  } finally {
    try { fs.unlinkSync(tmpBundle); } catch {}
  }
}

function cleanNarrationText(raw) {
  return (raw || '')
    .trim()
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildJobsForCase(caseDef, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP) {
  const jobs = [];
  const seenUrls = new Set();
  const safeSlug = (s) => String(s || '').replace(/[^a-zA-Z0-9_]/g, '_');
  const prefix = CASE_VOICE_PREFIX[caseDef.id] || safeSlug(caseDef.id).slice(0, 12);
  const npcIndexMap = new Map((caseDef.npcs || []).map((n, idx) => [n.id, idx]));
  const pushJob = (relUrl, npcId, mood, rawText, tag, mapTargets = {}) => {
    if (!relUrl) throw new Error(`Missing static voice URL for ${caseDef.id} / ${tag}`);
    if (seenUrls.has(relUrl)) return;
    seenUrls.add(relUrl);
    const spoken = npcId === 'narrator' ? cleanNarrationText(rawText) : extractSpokenText(rawText);
    if (!spoken) throw new Error(`Empty spoken text for ${caseDef.id} / ${tag}`);
    const role = resolveRoleActing(npcId, npcIndexMap.get(npcId) ?? 0);
    jobs.push({
      caseId: caseDef.id,
      caseTitle: caseDef.title,
      difficultyTier: caseDef.difficultyTier ?? 1,
      relUrl,
      outPath: path.join(PUBLIC_DIR, relUrl.replace(/^\//, '')),
      npcId,
      voice: role.voice,
      mood,
      spoken,
      textHash: crypto.createHash('sha1').update(`${LOCKED_MODEL}|${role.voice}|${mood}|${spoken}`).digest('hex').slice(0, 12),
      tag,
      voiceKeys: mapTargets.voiceKeys || [],
      cutsceneKeys: mapTargets.cutsceneKeys || [],
    });
  };

  // 1) 开场 3 条（省略剧情介绍页 briefing）
  caseDef.openingShots.forEach((shot, i) => {
    const key = `${caseDef.id}:opening:${i}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_nar_open_${i}.mp3` : '');
    pushJob(url, 'narrator', 'narrator', shot.caption, key, { cutsceneKeys: [key] });
  });

  // 2) 11 张初始证词 + 1 张锁档密证
  for (const slip of caseDef.slips.filter((s) => !s.locked)) {
    const k = `${slip.npcId}:${extractSpokenText(slip.originalText).slice(0, 220)}`;
    const url = STATIC_VOICE_MAP[k] || (prefix ? `/audio/voice/${prefix}_slip_${safeSlug(slip.id)}.mp3` : '');
    pushJob(url, slip.npcId, 'card', slip.originalText, `slip:${slip.id}`, { voiceKeys: [k] });
  }
  for (const npc of caseDef.npcs) {
    if (npc.secretUnlockText) {
      const k = `${npc.id}:${extractSpokenText(npc.secretUnlockText).slice(0, 220)}`;
      const url = STATIC_VOICE_MAP[k] || (prefix ? `/audio/voice/${prefix}_secret_${safeSlug(npc.id)}.mp3` : '');
      pushJob(url, npc.id, 'hit', npc.secretUnlockText, `secret:${npc.id}`, { voiceKeys: [k] });
    }
  }

  // 3) 9 条改口证词 + 2~3 条路线 B 假改口（卡片与过场 1 音 2 用）+ 3 条物证旁白
  for (const rule of caseDef.contradictions) {
    const slip = caseDef.slips.find((s) => s.id === rule.revisedSlipId);
    const k = `${slip.npcId}:${extractSpokenText(rule.newText).slice(0, 220)}`;
    const url = STATIC_VOICE_MAP[k] || (prefix ? `/audio/voice/${prefix}_rev_${safeSlug(rule.id)}.mp3` : '');
    pushJob(url, slip.npcId, 'hit', rule.newText, `rev:${rule.id}`, { voiceKeys: [k] });
  }
  for (const rule of caseDef.contradictions) {
    if (!rule.bluff) continue;
    const key = `${caseDef.id}:bluff:${rule.id}`;
    const cardKey = `${rule.speakerNpcId}:${extractSpokenText(rule.bluff.newText).slice(0, 220)}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_bluff_${safeSlug(rule.id)}.mp3` : '');
    pushJob(url, rule.speakerNpcId, 'bluff', rule.bluff.newText, key, { voiceKeys: [cardKey], cutsceneKeys: [key] });
  }
  for (const ev of caseDef.evidences) {
    const evText = `${ev.title}。${ev.detail}`;
    const k = `narrator:${extractSpokenText(evText).slice(0, 220)}`;
    const url = STATIC_VOICE_MAP[k] || (prefix ? `/audio/voice/${prefix}_ev_${safeSlug(ev.id)}.mp3` : '');
    pushJob(url, 'narrator', 'narrator', evText, `ev:${ev.id}`, { voiceKeys: [k] });
  }

  // 4) 9 条命中过场 + 3 条招供过场 + 3 条 miss 过场（locked 复用 miss，repeat 省略）
  for (const rule of caseDef.contradictions) {
    const key = `${caseDef.id}:rule:${rule.id}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_cut_${safeSlug(rule.id)}.mp3` : '');
    pushJob(url, rule.speakerNpcId, 'hit', rule.fallbackDialogue, key, { cutsceneKeys: [key] });
  }
  for (const npc of caseDef.npcs) {
    const key = `${caseDef.id}:confess:${npc.id}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_cut_confess_${safeSlug(npc.id)}.mp3` : '');
    pushJob(url, npc.id, 'confess', npc.confessText, key, { cutsceneKeys: [key] });
  }
  const extra = EXTRA_CUTSCENE_LINES[caseDef.id];
  for (const npc of caseDef.npcs) {
    const key = `${caseDef.id}:miss:${npc.id}`;
    const lockedKey = `${caseDef.id}:locked:${npc.id}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_cut_miss_${safeSlug(npc.id)}.mp3` : '');
    const missLine = extra?.miss?.[npc.id] || '“大人明鉴，这两桩事风马牛不相及，实在扯不到一处，还请另寻实据。”';
    pushJob(url, npc.id, 'miss', missLine, key, { cutsceneKeys: [key, lockedKey] });
  }

  // 5) 5 条结局旁白
  for (const endId of ['truth', 'curved', 'scapegoat', 'sealed', 'partial']) {
    const end = caseDef.endings[endId];
    const key = `${caseDef.id}:ending:${endId}`;
    const url = STATIC_CUTSCENE_VOICE_MAP[key] || (prefix ? `/audio/voice/${prefix}_nar_end_${endId}.mp3` : '');
    pushJob(url, 'narrator', 'narrator', `${end.title}。${end.body}`, key, { cutsceneKeys: [key] });
  }

  const expectedCount = 47 + caseDef.contradictions.filter((r) => Boolean(r.bluff)).length;
  if (jobs.length !== expectedCount || jobs.length > 50) {
    throw new Error(`Expected ${expectedCount} (<=50) jobs for ${caseDef.id}, got ${jobs.length}`);
  }
  return jobs;
}

/**
 * 构建历史逻辑调整新增的语音补录队列（按优先顺序排列）：
 * 1) bonusContradictions 补充矛盾改口证词卡 + 命中过场（23 卷 27 条 → 54 条）
 * 2) 主线 contradictions 的 altPairs.dialogueOverride 专属过场（21 条）
 * 3) bonusContradictions 的 altPairs.dialogueOverride 专属过场（同卷同角色同台词自动去重共享 1 份 MP3，44 条独立音频覆盖 45 处等效对子）
 */
export function buildLogicSupplementJobs(orderedCases, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP) {
  const safeSlug = (s) => String(s || '').replace(/[^a-zA-Z0-9_]/g, '_');
  const bonusJobs = [];
  const mainAltJobs = [];
  const bonusAltJobs = [];
  const seenUrls = new Set();

  /** 补录过场对白（bonus_cut / alt / balt）本身已是人物直接台词，仅剥最外层配对引号与括号舞台指示，绝不按句中引用词截断整句 */
  const cleanDirectSpeech = (raw) => {
    let s = String(raw || '').trim();
    if ((s.startsWith('“') && s.endsWith('”')) || (s.startsWith('「') && s.endsWith('」'))) {
      s = s.slice(1, -1);
    }
    return s
      .replace(/（[^）]*）/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const makeJob = (caseDef, relUrl, npcId, mood, rawText, tag, mapTargets = {}, directSpeech = false) => {
    const npcIndexMap = new Map((caseDef.npcs || []).map((n, idx) => [n.id, idx]));
    const spoken =
      npcId === 'narrator'
        ? cleanNarrationText(rawText)
        : directSpeech
          ? cleanDirectSpeech(rawText)
          : extractSpokenText(rawText);
    if (!spoken) throw new Error(`Empty supplement spoken text for ${caseDef.id} / ${tag}`);
    const role = resolveRoleActing(npcId, npcIndexMap.get(npcId) ?? 0);
    return {
      caseId: caseDef.id,
      caseTitle: caseDef.title,
      difficultyTier: caseDef.difficultyTier ?? 1,
      isSupplement: true,
      relUrl,
      outPath: path.join(PUBLIC_DIR, relUrl.replace(/^\//, '')),
      npcId,
      voice: role.voice,
      mood,
      spoken,
      textHash: crypto.createHash('sha1').update(`${LOCKED_MODEL}|${role.voice}|${mood}|${spoken}`).digest('hex').slice(0, 12),
      tag,
      voiceKeys: [...(mapTargets.voiceKeys || [])],
      cutsceneKeys: [...(mapTargets.cutsceneKeys || [])],
    };
  };

  for (const caseDef of orderedCases) {
    const prefix = CASE_VOICE_PREFIX[caseDef.id] || safeSlug(caseDef.id).slice(0, 12);

    // 1) bonusContradictions: 改口证词卡 + 命中过场
    for (const b of caseDef.bonusContradictions || []) {
      const slip = caseDef.slips.find((s) => s.id === b.revisedSlipId);
      if (!slip) throw new Error(`Missing revisedSlipId ${b.revisedSlipId} for bonus rule ${b.id}`);
      const revKey = `${slip.npcId}:${extractSpokenText(b.newText).slice(0, 220)}`;
      const revUrl = STATIC_VOICE_MAP[revKey] || `/audio/voice/${prefix}_bonus_rev_${safeSlug(b.id)}.mp3`;
      if (!seenUrls.has(revUrl)) {
        seenUrls.add(revUrl);
        bonusJobs.push(makeJob(caseDef, revUrl, slip.npcId, 'hit', b.newText, `bonus_rev:${b.id}`, { voiceKeys: [revKey] }, false));
      }
      const cutKey = `${caseDef.id}:rule:${b.id}`;
      const cutUrl = STATIC_CUTSCENE_VOICE_MAP[cutKey] || `/audio/voice/${prefix}_bonus_cut_${safeSlug(b.id)}.mp3`;
      if (!seenUrls.has(cutUrl)) {
        seenUrls.add(cutUrl);
        bonusJobs.push(makeJob(caseDef, cutUrl, b.speakerNpcId, 'hit', b.fallbackDialogue, `bonus_cut:${b.id}`, { cutsceneKeys: [cutKey] }, true));
      }
    }

    // 2) 主线 contradictions altPairs.dialogueOverride
    const altDedupMap = new Map();
    for (const r of caseDef.contradictions || []) {
      const alts = r.altPairs || [];
      for (let altIdx = 0; altIdx < alts.length; altIdx++) {
        const entry = alts[altIdx];
        if (!entry || Array.isArray(entry) || !entry.dialogueOverride) continue;
        const cutKey = `${caseDef.id}:alt:${r.id}:${altIdx}`;
        const dedupSig = `${caseDef.id}|${r.speakerNpcId}|${cleanDirectSpeech(entry.dialogueOverride)}`;
        if (altDedupMap.has(dedupSig)) {
          const existing = altDedupMap.get(dedupSig);
          if (!existing.cutsceneKeys.includes(cutKey)) existing.cutsceneKeys.push(cutKey);
          continue;
        }
        const url = STATIC_CUTSCENE_VOICE_MAP[cutKey] || `/audio/voice/${prefix}_alt_${safeSlug(r.id)}_${altIdx}.mp3`;
        if (!seenUrls.has(url)) {
          seenUrls.add(url);
          const job = makeJob(caseDef, url, r.speakerNpcId, 'hit', entry.dialogueOverride, `alt:${r.id}:${altIdx}`, { cutsceneKeys: [cutKey] }, true);
          altDedupMap.set(dedupSig, job);
          mainAltJobs.push(job);
        }
      }
    }

    // 3) 补充 bonusContradictions altPairs.dialogueOverride（同卷同角色同台词复用同一 MP3）
    for (const b of caseDef.bonusContradictions || []) {
      const alts = b.altPairs || [];
      for (let altIdx = 0; altIdx < alts.length; altIdx++) {
        const entry = alts[altIdx];
        if (!entry || Array.isArray(entry) || !entry.dialogueOverride) continue;
        const cutKey = `${caseDef.id}:alt:${b.id}:${altIdx}`;
        const dedupSig = `${caseDef.id}|${b.speakerNpcId}|${cleanDirectSpeech(entry.dialogueOverride)}`;
        if (altDedupMap.has(dedupSig)) {
          const existing = altDedupMap.get(dedupSig);
          if (!existing.cutsceneKeys.includes(cutKey)) existing.cutsceneKeys.push(cutKey);
          continue;
        }
        const url = STATIC_CUTSCENE_VOICE_MAP[cutKey] || `/audio/voice/${prefix}_balt_${safeSlug(b.id)}_${altIdx}.mp3`;
        if (!seenUrls.has(url)) {
          seenUrls.add(url);
          const job = makeJob(caseDef, url, b.speakerNpcId, 'hit', entry.dialogueOverride, `balt:${b.id}:${altIdx}`, { cutsceneKeys: [cutKey] }, true);
          altDedupMap.set(dedupSig, job);
          bonusAltJobs.push(job);
        }
      }
    }
  }

  return [...bonusJobs, ...mainAltJobs, ...bonusAltJobs];
}

/** 将新录制且物理落盘存在的语音映射安全同步回 src/audio/staticVoiceMap.ts（严禁写入未落盘假路径） */
function syncStaticVoiceMap(existingVoiceMap, existingCutMap, allJobs) {
  const nextVoice = { ...existingVoiceMap };
  const nextCut = { ...existingCutMap };
  let added = 0;
  for (const job of allJobs) {
    if (!fs.existsSync(job.outPath) || fs.statSync(job.outPath).size < 1000) continue;
    for (const vk of job.voiceKeys || []) {
      if (nextVoice[vk] !== job.relUrl) {
        nextVoice[vk] = job.relUrl;
        added++;
      }
    }
    for (const ck of job.cutsceneKeys || []) {
      if (nextCut[ck] !== job.relUrl) {
        nextCut[ck] = job.relUrl;
        added++;
      }
    }
  }
  if (added === 0) return 0;
  const outTs = [
    '/**',
    ' * 预录静态音频映射表（由 scripts/remake_cases4_7_31flash.mjs 维护，仅登记物理存在的文件）',
    ' */',
    '',
    `export const STATIC_VOICE_MAP: Record<string, string> = ${JSON.stringify(nextVoice, null, 2)};`,
    '',
    `export const STATIC_CUTSCENE_VOICE_MAP: Record<string, string> = ${JSON.stringify(nextCut, null, 2)};`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(ROOT, 'src', 'audio', 'staticVoiceMap.ts'), outTs);
  return added;
}

function loadProgress() {
  if (fs.existsSync(PROGRESS_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(PROGRESS_PATH, 'utf8'));
    } catch {}
  }
  return { model: LOCKED_MODEL, updatedAt: null, completed: {} };
}

function saveProgress(progress) {
  progress.updatedAt = new Date().toISOString();
  fs.writeFileSync(PROGRESS_PATH, JSON.stringify(progress, null, 2));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export const RPM_WINDOW_MS = 61_000;
export const RPM_MAX_REQUESTS = 9;
export const MIN_REQUEST_GAP_MS = 6_600;
export const DAILY_RPD_TARGET = 100;

export function fingerprintApiKey(key) {
  if (!key) return 'none';
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 8);
}

const CURRENT_KEY_FP = fingerprintApiKey(API_KEY);

const PACIFIC_DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 返回某时间戳对应的美国太平洋自然日（YYYY-MM-DD，自动处理 PST/PDT 与 16:00/15:00 UTC+8 日界） */
export function getPacificDayKey(ts = Date.now()) {
  return PACIFIC_DAY_FMT.format(new Date(ts));
}

/** 统计当前太平洋自然日内（本 RPD 周期）实际落盘的语音条数；若提供 keyFp 则优先仅统计同 Key 指纹记录 */
export function countRecordedInCurrentPacificDay(progress, nowMs = Date.now(), keyFp = null) {
  const todayKey = getPacificDayKey(nowMs);
  let count = 0;
  for (const item of Object.values(progress?.completed || {})) {
    if (!item?.recordedAt) continue;
    if (keyFp && item.keyFp && item.keyFp !== keyFp) continue;
    if (keyFp && !item.keyFp) continue;
    const ms = Date.parse(item.recordedAt);
    if (Number.isFinite(ms) && getPacificDayKey(ms) === todayKey) {
      count++;
    }
  }
  return count;
}

/** 解析 Google 429 响应中的 "Please retry in ..." 或 retryDelay（返回秒数，解析不到返回 null） */
export function parseRetryDelaySeconds(bodyText) {
  if (!bodyText) return null;
  const textMatch = bodyText.match(/Please retry in\s+(?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i);
  if (textMatch) {
    const h = Number(textMatch[1] || 0);
    const m = Number(textMatch[2] || 0);
    const s = Number(textMatch[3] || 0);
    const total = h * 3600 + m * 60 + s;
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  const jsonMatch = bodyText.match(/"retryDelay"\s*:\s*"([\d.]+)s"/i);
  if (jsonMatch) {
    const total = Number(jsonMatch[1]);
    return Number.isFinite(total) && total > 0 ? total : null;
  }
  return null;
}

/**
 * 根据本太平洋日已落盘条数决定 per_day 429 的跨分片冷却复验阶梯（秒）：
 * - 已满 >=100：仍做 2 轮 [65, 120] 确认后收官（防止跨 Key 切换或计数器误差）
 * - 未满 <100：严禁 1 击即停，按 65s -> 120s -> 180s 做满 3 轮跨分片冷却复验，防止 Google 分布式配额分片提前虚报早停
 */
export function getDaily429CooldownSchedule(todayRecordedCount) {
  if (todayRecordedCount >= DAILY_RPD_TARGET) {
    return [65, 120];
  }
  return [65, 120, 180];
}

/** 计算 61s 滑动窗口（<=9次/窗）+ 最小间距所需的等待毫秒数 */
export function computeRateLimitWaitMs(recentTimestamps, nowMs = Date.now()) {
  const active = recentTimestamps.filter((t) => nowMs - t < RPM_WINDOW_MS);
  let waitMs = 0;
  if (active.length > 0) {
    const last = active[active.length - 1];
    waitMs = Math.max(waitMs, MIN_REQUEST_GAP_MS - (nowMs - last));
  }
  if (active.length >= RPM_MAX_REQUESTS) {
    const oldest = active[0];
    waitMs = Math.max(waitMs, RPM_WINDOW_MS + 500 - (nowMs - oldest));
  }
  return Math.max(0, waitMs);
}

const recentRequestTimestamps = [];
async function callGemini31Tts(voice, reqPrompt) {
  // 严格遵守 Tier 1 10 RPM：真实 61s 滑动窗口 <= 9 次 + 最小 6.6s 间距，彻底杜绝 RPM 误撞
  while (true) {
    const now = Date.now();
    while (recentRequestTimestamps.length > 0 && now - recentRequestTimestamps[0] >= RPM_WINDOW_MS) {
      recentRequestTimestamps.shift();
    }
    const waitMs = computeRateLimitWaitMs(recentRequestTimestamps, now);
    if (waitMs <= 0) break;
    await sleep(waitMs);
  }
  recentRequestTimestamps.push(Date.now());

  let resp;
  let bodyText;
  try {
    resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${LOCKED_MODEL}:generateContent?key=${API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: reqPrompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
      }
    );
    bodyText = await resp.text();
  } catch (netErr) {
    return { ok: false, status: 0, isDaily: false, retrySec: null, err: `network error: ${netErr?.cause?.code || netErr?.message || netErr}` };
  }
  if (!resp.ok) {
    const isDaily =
      resp.status === 429 &&
      /PerDay|per_day|GenerateRequestsPerDay/i.test(bodyText) &&
      !/PerMinute|per_minute/i.test(bodyText);
    const retrySec = resp.status === 429 ? parseRetryDelaySeconds(bodyText) : null;
    return { ok: false, status: resp.status, isDaily, retrySec, err: bodyText.slice(0, 600) };
  }
  const data = JSON.parse(bodyText);
  const cand = data?.candidates?.[0];
  const part = cand?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
  if (!part?.data) {
    return { ok: false, status: 200, isDaily: false, retrySec: null, err: `empty audio (${cand?.finishReason || 'unknown'})` };
  }
  return { ok: true, raw: Buffer.from(part.data, 'base64'), mime: part.mimeType || 'audio/L16;codec=pcm;rate=24000' };
}

let tmpDir = null;
function ensureTmpDir() {
  if (!tmpDir) tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rashomon-31flash-'));
  return tmpDir;
}
/**
 * 极少数历史案情台词因直白描写凶杀/焚尸/胁迫幼子等细节多次触发 Gemini TTS SAFETY 空音频拦截；
 * 仅在 TTS 朗读入参阶段微调措辞以保剧情与情绪完全一致，不改游戏文案与 STATIC_VOICE_MAP 键名。
 */
const TTS_SPOKEN_OVERRIDES = {
  '/audio/voice/wpj_rev_wpj_lishi_l1_tally.mp3':
    '连后院废沟里那块撕破沾满草乌药酒渍和污痕的永盛蓝印包袱角都挖出来了！民妇方才硬说后厢热酒清白绝无药渍污痕，老天爷不饶人啊！推官大人，我全都招了——九月十七夜是赵大瞧见刘世昌沉甸甸二百两官银红了眼，举着烧火铁钳威逼民妇，逼我把窑场驱虫用的草乌药根煎进热酒端去后厢！刘客商主仆喝下不久便头晕昏倒，挣扎撕破了蓝印银袱蹭上药渍，赵大狠心害了二人性命抢走银子，顺手把那角脏布扫进了后院废沟！',
  '/audio/voice/wpj_rev_wpj_lishi_secret.mp3':
    '妆匣夹底里民妇缝藏的永盛丝号蓝布残角与窑场藏银暗账既已当堂展开，民妇再无半句遮掩！刘客商那二百两汴京永盛丝号官银，除却赵大九月十九夜改铸银锭零星花用外，其余一百六十余两全埋在灶房西南角青砖地窖的陶坛底下！赵大九月十八夜支走胡四封窑灭迹、拌灰烧盆，事后更百般逼迫民妇，定下卯时平安离去的夫妻串供！民妇日夜害怕他东窗事发拉我顶包，才趁他不备偷藏一角蓝布、抄下藏银暗账缝在妆匣夹底作实证！',
  '/audio/voice/wpj_cut_confess_zhaolishi.mp3':
    '推官青天大老爷明鉴，民妇全都照实招了！九月十七夜刘客商主仆投宿窑场，是赵大见财起意，逼着民妇把草乌药根煎进热酒端去后厢；待主仆昏倒，赵大狠心害了二人性命，抢走二百两官银和湖州素绢！九月十八日酉时他借口泥湿打发伙计胡四回镇，半夜独自封死二号黑窑灭迹，把灰渣掺进黑泥烧成乌盆！事后他把百余两银子埋进灶房地窖，又改铸银锭抹去永盛戳记，再三逼迫民妇咬死客商卯时自行离去！民妇日夜担惊受怕，哪敢真同他一条心啊！',
};

function encodeToMp3(rawBuf, job, outPath, spokenOverride = null) {
  const dir = ensureTmpDir();
  const safeId = job.tag.replace(/[^a-zA-Z0-9_-]/g, '_');
  const isWav = rawBuf.length >= 4 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF';
  const rawPath = path.join(dir, `${safeId}.${isWav ? 'wav' : 'pcm'}`);
  const normWav = path.join(dir, `${safeId}_norm.wav`);
  const tmpMp3 = path.join(dir, `${safeId}.mp3`);
  fs.writeFileSync(rawPath, rawBuf);
  const inputArgs = isWav ? ['-i', rawPath] : ['-f', 's16le', '-ar', '24000', '-ac', '1', '-i', rawPath];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputArgs, '-ar', '24000', '-ac', '1', normWav]);
  fs.unlinkSync(rawPath);

  const afChain = 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=9';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', normWav, '-af', afChain, '-ar', '24000', '-ac', '1', '-b:a', '48k', tmpMp3]);
  fs.unlinkSync(normWav);

  const dur = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', tmpMp3])
      .toString()
      .trim()
  );
  const size = fs.statSync(tmpMp3).size;
  const effectiveSpoken = spokenOverride || job.spoken;
  const minExpectedDur = Math.max(1.2, effectiveSpoken.length * 0.13);
  if (!Number.isFinite(dur) || dur < minExpectedDur || size < 3500) {
    fs.unlinkSync(tmpMp3);
    throw new Error(`Invalid or truncated mp3: dur=${dur}s (<${minExpectedDur.toFixed(1)}s for ${effectiveSpoken.length} chars) size=${size}`);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.copyFileSync(tmpMp3, outPath);
  fs.unlinkSync(tmpMp3);
  return { dur, size };
}

function backupOriginalIfNeeded(job) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const baseName = path.basename(job.outPath);
  const dst = path.join(BACKUP_DIR, baseName);
  if (!fs.existsSync(dst) && fs.existsSync(job.outPath)) {
    fs.copyFileSync(job.outPath, dst);
  }
}

async function main() {
  const {
    PLAYABLE_CASES,
    STATIC_VOICE_MAP,
    STATIC_CUTSCENE_VOICE_MAP,
  } = await loadGameData();

  // 严格按「新 1 阶 → 新 2 阶 → 新 3 阶 → 新 4 阶 → 新 5 阶」动态排定全正卷主干 + 逻辑调整补录队列
  const orderedCases = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
  const mainJobs = orderedCases.flatMap((c) => buildJobsForCase(c, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP));
  const supplementJobs = buildLogicSupplementJobs(orderedCases, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
  const allJobs = [...mainJobs, ...supplementJobs];

  const progress = loadProgress();
  const pending = allJobs.filter(
    (j) =>
      (!ONLY_CASES || ONLY_CASES.has(j.caseId)) &&
      (FORCE || !progress.completed[j.relUrl] || progress.completed[j.relUrl].textHash !== j.textHash)
  );

  const pacificDayAtStart = getPacificDayKey();
  const initialTodayCount = countRecordedInCurrentPacificDay(progress, Date.now(), CURRENT_KEY_FP);
  const initialTodayAll = countRecordedInCurrentPacificDay(progress);
  const mainDone = mainJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
  const supDone = supplementJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
  console.log(`=== 《羅生門》全 ${orderedCases.length} 卷正卷 3.1 Flash TTS 统一补录（主干 ${mainDone}/${mainJobs.length} + 逻辑补录 ${supDone}/${supplementJobs.length}） ===`);
  console.log(`锁定模型: ${LOCKED_MODEL} | 总计: ${allJobs.length} 条 | 已完成: ${allJobs.length - pending.length} 条 | 待录: ${pending.length} 条 | 太平洋日(${pacificDayAtStart})同Key已实录: ${initialTodayCount}/${DAILY_RPD_TARGET} (全Key合计 ${initialTodayAll})`);

  for (const c of orderedCases) {
    const cJobs = mainJobs.filter((j) => j.caseId === c.id);
    const cDone = cJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
    const sJobs = supplementJobs.filter((j) => j.caseId === c.id);
    const sDone = sJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
    const supLabel = sJobs.length > 0 ? ` (+逻辑补录 ${sDone}/${sJobs.length})` : '';
    console.log(`  - [T${c.difficultyTier ?? 1}] ${c.id} 《${c.title}》: ${cDone}/${cJobs.length}${supLabel}`);
  }

  if (DRY_RUN) {
    console.log(`[DRY-RUN] 全部 ${allJobs.length} 条路径、声线与最新文案校验通过！下一批待录首 10 条：`);
    for (const j of pending.slice(0, 10)) {
      console.log(`    -> [T${j.difficultyTier}] ${j.caseId} | ${path.basename(j.outPath)} (${j.npcId}/${j.voice}, ${j.mood})`);
    }
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(0);
  }

  let doneThisRun = 0;
  let quotaExhausted = false;

  for (const job of pending) {
    if (doneThisRun >= MAX_CLIPS_THIS_RUN) break;
    const role = resolveRoleActing(job.npcId);
    const moodHint = MOOD_HINTS[job.mood] || MOOD_HINTS.card;
    const ttsSpoken = TTS_SPOKEN_OVERRIDES[job.relUrl] || job.spoken;
    const fullPrompt = `Speak as ${role.base}, ${moodHint}: ${ttsSpoken}`;
    const shortPrompt = `Speak as ${role.short}: ${ttsSpoken}`;

    let success = false;
    let non429Attempts = 0;
    let rpm429Consecutive = 0;
    let daily429Consecutive = 0;
    let promptAttempt = 0;

    while (non429Attempts < 4) {
      promptAttempt++;
      const prompt = promptAttempt <= 2 ? fullPrompt : shortPrompt;
      const res = await callGemini31Tts(role.voice, prompt);
      if (res.ok) {
        try {
          backupOriginalIfNeeded(job);
          const { dur, size } = encodeToMp3(res.raw, job, job.outPath, ttsSpoken);
          progress.completed[job.relUrl] = {
            caseId: job.caseId,
            npcId: job.npcId,
            voice: role.voice,
            model: LOCKED_MODEL,
            tag: job.tag,
            textHash: job.textHash,
            dur: Number(dur.toFixed(2)),
            size,
            keyFp: CURRENT_KEY_FP,
            recordedAt: new Date().toISOString(),
          };
          saveProgress(progress);
          doneThisRun++;
          rpm429Consecutive = 0;
          daily429Consecutive = 0;
          const totalDone = allJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
          const todayDone = countRecordedInCurrentPacificDay(progress, Date.now(), CURRENT_KEY_FP);
          console.log(`[${totalDone}/${allJobs.length} | 同Key今日 ${todayDone}/${DAILY_RPD_TARGET}] OK ${job.caseId} ${path.basename(job.outPath)} (${job.npcId}/${role.voice}, ${dur.toFixed(1)}s, ${(size / 1024).toFixed(1)}KB)`);
          success = true;
          break;
        } catch (encErr) {
          non429Attempts++;
          console.warn(`  [encode attempt ${non429Attempts}] encode err for ${job.relUrl}: ${encErr.message}`);
        }
      } else {
        console.warn(`  [attempt ${promptAttempt}] HTTP ${res.status} (${job.relUrl}): ${res.err}`);
        if (res.status === 429) {
          if (res.isDaily) {
            const todayDone = countRecordedInCurrentPacificDay(progress, Date.now(), CURRENT_KEY_FP);
            const schedule = getDaily429CooldownSchedule(todayDone);
            if (daily429Consecutive < schedule.length) {
              const waitSec = schedule[daily429Consecutive];
              daily429Consecutive++;
              saveProgress(progress);
              console.log(
                `  [防早停冷却复验 ${daily429Consecutive}/${schedule.length}] 太平洋日已实录 ${todayDone}/${DAILY_RPD_TARGET} 条，疑似分布式配额分片提前虚报 per_day 429，冷却 ${waitSec}s 后跨分片复验...`
              );
              await sleep(waitSec * 1000);
              continue;
            }
            console.log(
              `>>> 连续 ${daily429Consecutive} 轮长冷却复验均仍返回 per_day 429（本太平洋日已实录 ${todayDone}/${DAILY_RPD_TARGET} 条），确认 ${LOCKED_MODEL} 当日 RPD 配额已彻底用尽，精准落盘暂停！`
            );
            quotaExhausted = true;
            break;
          }
          // RPM / 短时突发 429：解析官方 Please retry in Xs 精准休眠
          rpm429Consecutive++;
          if (rpm429Consecutive > 3) {
            console.log(`>>> 连续 ${rpm429Consecutive} 次短时 429 仍未恢复，精准落盘暂停！`);
            quotaExhausted = true;
            break;
          }
          const waitSec = res.retrySec ? Math.min(Math.max(Math.ceil(res.retrySec) + 2, 15), 95) : rpm429Consecutive === 1 ? 25 : 62;
          console.log(`  [RPM 精准退避 ${rpm429Consecutive}/3] 按限流提示等待 ${waitSec}s 后重试...`);
          await sleep(waitSec * 1000);
        } else {
          non429Attempts++;
          await sleep(5000 * non429Attempts);
        }
      }
    }
    if (quotaExhausted) break;
    if (!success) {
      console.error(`  [WARN] 跳过失败条目 ${job.relUrl}，下次运行将自动重试`);
    }
  }

  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  saveProgress(progress);
  if (doneThisRun > 0) {
    const synced = syncStaticVoiceMap(STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP, allJobs);
    if (synced > 0) console.log(`已自动同步 ${synced} 条新落盘音频映射至 src/audio/staticVoiceMap.ts`);
  }

  const remaining = allJobs.filter((j) => progress.completed[j.relUrl]?.textHash !== j.textHash).length;
  const finalTodayCount = countRecordedInCurrentPacificDay(progress, Date.now(), CURRENT_KEY_FP);
  const finalTodayAll = countRecordedInCurrentPacificDay(progress);
  const finalMainDone = mainJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
  const finalSupDone = supplementJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
  console.log(`\n=== 本次执行汇总 ===`);
  console.log(`本次新录: ${doneThisRun} 条 | 太平洋日(${getPacificDayKey()})同Key实录: ${finalTodayCount}/${DAILY_RPD_TARGET} (全Key合计 ${finalTodayAll}) | 全仓完成: ${allJobs.length - remaining}/${allJobs.length} 条（主干 ${finalMainDone}/${mainJobs.length} + 逻辑补录 ${finalSupDone}/${supplementJobs.length}） | 剩余: ${remaining} 条`);
  for (const c of orderedCases) {
    const cJobs = mainJobs.filter((j) => j.caseId === c.id);
    const cDone = cJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
    const sJobs = supplementJobs.filter((j) => j.caseId === c.id);
    const sDone = sJobs.filter((j) => progress.completed[j.relUrl]?.textHash === j.textHash).length;
    const supLabel = sJobs.length > 0 ? ` (+逻辑补录 ${sDone}/${sJobs.length})` : '';
    console.log(`  - [T${c.difficultyTier ?? 1}] ${c.id} 《${c.title}》: ${cDone}/${cJobs.length}${supLabel}`);
  }

  if (remaining === 0) {
    process.exit(0);
  }
  process.exit(quotaExhausted ? 2 : 1);
}

if (IS_MAIN) {
  main().catch((err) => {
    console.error(err);
    if (tmpDir) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
    process.exit(1);
  });
}

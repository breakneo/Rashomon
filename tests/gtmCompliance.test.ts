import { describe, expect, it } from 'vitest';
import { checkCompliance, extractTextFromInput } from '../scripts/gtm/compliance_check.mjs';
import { runNodeScript } from './_nodeTestHelpers.mjs';

const VALID_XHS_COPY = [
  '北宋雪夜骤崩｜《烛影斧声》三方口供全对不上，你先戳穿谁？',
  '',
  '正史只留寥寥一笔，三名亲历者却各执一词。你只有十支烛火，最后由你落笔定稿。',
  '',
  '第一卷就藏着连环反咬，评论区说说你怀疑谁在撒谎，喜欢历史推理可站内搜索「羅生門」。',
  '',
  '合规提示：本图文插画与配音含 AI 辅助生成，案情为基于传世史料的推理演绎。',
].join('\n');

describe('GTM 发布前合规与防封门禁（compliance_check.mjs）', () => {
  it('合规的小红书笔记文案通过全部 4 项门禁（不误杀“最后”“第一卷”）', () => {
    const res = checkCompliance(VALID_XHS_COPY, { platform: 'xhs' });
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('精准拦截《广告法》绝对化禁用词（最 / 第一 / 全网唯一 / 100%）', () => {
    const bad = [
      '全网唯一最好玩的古风推理游戏，历史推理第一名，100% 必爆！',
      '',
      '欢迎来玩《烛影斧声》，体验当堂对质。',
      '',
      '说明：画面与配音含 AI 辅助生成。',
    ].join('\n');
    const res = checkCompliance(bad, { platform: 'general' });
    expect(res.ok).toBe(false);
    const adErr = res.errors.find((e) => e.rule === 'ad_law_absolute_words');
    expect(adErr).toBeDefined();
    expect(adErr!.matches).toEqual(expect.arrayContaining(['全网唯一', '最好玩', '第一名', '100%']));
  });

  it('小红书平台严禁外链、二维码、导流话术与微信谐音变体', () => {
    const badXhs = [
      '雪夜骤崩悬案，三方证词彼此矛盾！',
      '',
      '点 https://rickren-luoshengmen.ms.show 或扫码进入，也可私信领攻略、加绿泡泡 vx 进群交流。',
      '',
      '说明：内容含 AI 辅助生成。',
    ].join('\n');
    const res = checkCompliance(badXhs, { platform: 'xhs' });
    expect(res.ok).toBe(false);
    const xhsErr = res.errors.find((e) => e.rule === 'xhs_anti_redirect');
    expect(xhsErr).toBeDefined();
    expect(xhsErr!.matches.some((m) => /https?:\/\//i.test(m))).toBe(true);
    expect(xhsErr!.matches).toEqual(expect.arrayContaining(['扫码', '私信领', '绿泡泡', 'vx', '进群']));
  });

  it('缺少显式 AI 辅助生成标识时强制拦截', () => {
    const noAi = [
      '北宋开宝九年雪夜骤崩，三方口供彼此抵牾。',
      '',
      '你作为执笔史官，在十支烛火燃尽前挑出供词漏洞。',
      '',
      '评论区聊聊你觉得谁在替幕后之人兜底？',
    ].join('\n');
    const res = checkCompliance(noAi, { platform: 'xhs' });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.rule === 'ai_disclosure_required')).toBe(true);
  });

  it('拦截扫读密度不合格（单段过长/不分段）与未替换占位符', () => {
    const wall = `这是一段完全不换行的超长文字用来测试移动端扫读密度门禁${'烛影斧声'.repeat(35)} {{TODO_LINK}} 含 AI 辅助生成。`;
    const res = checkCompliance(wall, { platform: 'xhs' });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.rule === 'format_scan_density')).toBe(true);
    expect(res.errors.some((e) => e.rule === 'format_paragraph_wall')).toBe(true);
    expect(res.errors.some((e) => e.rule === 'format_broken_tokens')).toBe(true);
  });

  it('支持 JSON 输入提取并可通过 CLI 返回正确退出码（0 放行 / 1 拦截）', () => {
    const jsonText = extractTextFromInput(
      JSON.stringify({
        title: '雪夜悬案｜《烛影斧声》',
        body: ['三方证词彼此矛盾，你先戳穿谁？', '评论区写下你的推断。'],
        footer: '说明：配图与配音含 AI 辅助生成。',
      }),
      'post.json'
    );
    expect(checkCompliance(jsonText, { platform: 'xhs' }).ok).toBe(true);

    const passRun = runNodeScript('scripts/gtm/compliance_check.mjs', [
      '--platform',
      'xhs',
      '--text',
      VALID_XHS_COPY,
    ]);
    expect(passRun.status).toBe(0);

    const failRun = runNodeScript('scripts/gtm/compliance_check.mjs', [
      '--platform',
      'xhs',
      '--text',
      '全网唯一最好玩，加微信进群领取链接！',
    ]);
    expect(failRun.status).toBe(1);
    expect(failRun.stderr).toContain('FAIL');
  });
});

import React from 'react';
import type { UserLlmProvider } from '../services/aiClient';

export interface SettingsModalProps {
  musicMuted: boolean;
  voiceEnabled: boolean;
  masterVolume: number;
  fontScale: 'std' | 'lg';
  canReplayTour: boolean;
  showGoHome: boolean;
  userProvider: UserLlmProvider;
  userApiKey: string;
  userModel: string;
  userDashScopeKey: string;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
  onVolumeChange: (pct: number) => void;
  onFontScaleChange: (next: 'std' | 'lg') => void;
  onReplayTour?: () => void;
  onRequestGoHome?: () => void;
  onChangeUserProvider: (p: UserLlmProvider) => void;
  onChangeUserApiKey: (k: string) => void;
  onChangeUserModel: (m: string) => void;
  onChangeUserDashScopeKey: (k: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  musicMuted,
  voiceEnabled,
  masterVolume,
  fontScale,
  canReplayTour,
  showGoHome,
  userProvider,
  userApiKey,
  userModel,
  userDashScopeKey,
  onToggleMusic,
  onToggleVoice,
  onVolumeChange,
  onFontScaleChange,
  onReplayTour,
  onRequestGoHome,
  onChangeUserProvider,
  onChangeUserApiKey,
  onChangeUserModel,
  onChangeUserDashScopeKey,
  onClose,
}) => {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-box settings-modal-box" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h3>设置</h3>
          <button className="btn-ghost sm" onClick={onClose}>
            关闭
          </button>
        </header>
        <div className="setting-switches">
          <button
            type="button"
            className={`btn-ghost sm ${!musicMuted ? 'active-tool' : ''}`}
            onClick={onToggleMusic}
          >
            背景音乐与音效：{musicMuted ? '已关闭' : '开启中'}
          </button>
          <button
            type="button"
            className={`btn-ghost sm ${voiceEnabled ? 'active-tool' : ''}`}
            onClick={onToggleVoice}
          >
            人物配音：{voiceEnabled ? '开启中' : '已关闭'}
          </button>
          {canReplayTour && onReplayTour && (
            <button type="button" className="btn-ghost sm" onClick={onReplayTour}>
              重看新手引导
            </button>
          )}
          {showGoHome && onRequestGoHome && (
            <button type="button" className="btn-ghost sm" onClick={onRequestGoHome}>
              返回首页
            </button>
          )}
        </div>
        <div className="setting-controls">
          <label className="setting-row">
            <span>总音量</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={musicMuted ? 0 : masterVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="调节总音量"
            />
            <em>{musicMuted ? '0%' : `${masterVolume}%`}</em>
          </label>
          <div className="setting-row">
            <span>阅读字号</span>
            <div className="setting-seg">
              <button
                type="button"
                className={`era-chip ${fontScale === 'std' ? 'on' : ''}`}
                onClick={() => onFontScaleChange('std')}
              >
                标准
              </button>
              <button
                type="button"
                className={`era-chip ${fontScale === 'lg' ? 'on' : ''}`}
                onClick={() => onFontScaleChange('lg')}
              >
                偏大
              </button>
            </div>
          </div>
        </div>
        <details className="settings-advanced">
          <summary>自定义接口密钥（可选，用于不限次自拟公案）</summary>
          <div className="settings-advanced-body">
            <div className="byok-provider-row" style={{ marginBottom: '8px' }}>
              <span>服务商</span>
              <div className="byok-provider-btns">
                <button
                  type="button"
                  className={`era-chip ${userProvider === 'modelscope' ? 'on' : ''}`}
                  onClick={() => onChangeUserProvider('modelscope')}
                >
                  魔搭社区
                </button>
                <button
                  type="button"
                  className={`era-chip ${userProvider === 'dashscope' ? 'on' : ''}`}
                  onClick={() => onChangeUserProvider('dashscope')}
                >
                  阿里云百炼
                </button>
              </div>
            </div>
            <label className="field">
              <span>
                {userProvider === 'dashscope'
                  ? '阿里云百炼 API Key（仅存本页内存）'
                  : '魔搭访问令牌（仅存本页内存）'}
              </span>
              <input
                type="password"
                value={userApiKey}
                onChange={(e) => onChangeUserApiKey(e.target.value)}
                placeholder={userProvider === 'dashscope' ? 'sk-…' : 'ms-…'}
              />
            </label>
            <label className="field" style={{ marginTop: '10px' }}>
              <span>可选：指定模型名（留空使用默认）</span>
              <input
                type="text"
                value={userModel}
                onChange={(e) => onChangeUserModel(e.target.value)}
                placeholder={userProvider === 'dashscope' ? 'qwen-plus' : 'Qwen/Qwen3.8-Flash-Next'}
              />
            </label>
            <label className="field" style={{ marginTop: '10px' }}>
              <span>可选：语音输入增强 Key（仅存本页内存）</span>
              <input
                type="password"
                value={userDashScopeKey}
                onChange={(e) => onChangeUserDashScopeKey(e.target.value)}
                placeholder="sk-…"
              />
            </label>
            <p className="byok-note" style={{ marginTop: '8px' }}>
              说明：配置接口密钥后，对质底栏将同步开启「附一句追问」自由问话与语音输入；未配置密钥时默认走确定性古风规则推演。
            </p>
          </div>
        </details>
      </div>
    </div>
  );
};

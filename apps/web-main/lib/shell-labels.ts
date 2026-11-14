export type ShellLang = '中文' | 'English';

/**
 * Application-shell copy per language.
 *
 * The live app shell has no language switcher of its own, but its labels follow
 * the same `wangpai.lang` value the marketing pages use. This map is transcribed
 * from the live shell captured with `wangpai.lang=English`
 * (`recon/tasks_en_shell.json` → `recon/captures/en_*.html`,
 * summarised in `recon/en_shell_titles.json`):
 *
 *   Home · My Assets · Community · Projects · All tools · Referral rewards ·
 *   API access · For teams · Pinned · Spaces · Video Generator · Video Upscaler ·
 *   Image Generator · Assistant · Voice Generator · Create · Flight Coins · Top up
 */
export const SHELL_LABELS: Record<string, string> = {
  创作: 'Create',
  首页: 'Home',
  我的资产: 'My Assets',
  社区: 'Community',
  我的项目: 'Projects',
  全部工具: 'All tools',
  邀请奖励: 'Referral rewards',
  'API 接入': 'API access',
  企业团队: 'For teams',
  已钉选: 'Pinned',
  无限画布: 'Spaces',
  视频生成: 'Video Generator',
  视频超分: 'Video Upscaler',
  视频转白膜: 'Video to Clay',
  图像生成: 'Image Generator',
  平台管理台: 'Admin console',
  'AI 助手': 'Assistant',
  语音生成: 'Voice Generator',
  元宝: 'Flight Coins',
  点击充值: 'Top up',
  收起侧栏: 'Collapse sidebar',
  展开侧栏: 'Expand sidebar',
  主题: 'Theme',
  浅色: 'Light',
  深色: 'Dark',
  跟随系统: 'System',
  打开菜单: 'Open menu',
};

/** `topbar-context-title` per route in English, read from the same captures. */
export const TOPBAR_TITLES_EN: Record<string, string> = {
  '/pricing': 'Flight Coins',
  '/assets': 'My Assets',
  '/explore': 'Community',
  '/explore/prompts': 'Community',
  '/tools': 'All tools',
  '/history': 'All projects',
  '/workspace': 'Workspace',
  '/canvas': 'Spaces',
  '/chat': 'Assistant',
  '/api-access': 'API access',
  '/settings': 'Settings',
  '/team': 'Team applications',
  '/referral': 'Referral rewards',
  // not present in the English captures (the pages 404'd or had no topbar);
  // taken from the matching sidebar labels
  '/generate': 'Video Generator',
  '/api-docs': 'API docs',
  '/console': 'Console',
  '/about': 'About us',
  '/blog': 'Blog',
  '/help': 'Help center',
};

export function shellLabel(label: string, lang: ShellLang): string {
  if (lang !== 'English') return label;
  return SHELL_LABELS[label] ?? label;
}

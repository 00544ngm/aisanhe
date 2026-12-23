/**
 * 站内模型 ID → 上游厂商模型名映射表。
 * 接入新厂商（如 opai / dianlitoken / next-router）时，只需按厂商分段追加映射即可。
 */
export const OPENAI_MODEL_MAP = {
  // -------------------------------- 通用 / 早期兼容映射
  'image-2': 'gpt-image-2',
  'image-3': 'gpt-image-2',
  'image-4': 'gpt-image-2',
  'image-8': 'gpt-image-2',
  wp_06f6c8c2171a: 'gpt-image-2',
  wp_071802523a79: 'gpt-image-2.5-flare',
  wp_11a9e2a7c7fd: 'gpt-image-2.5-sunburst',

  // -------------------------------- 路线七：ArtArt / CatsAPI（猫图）
  wp_cats_gptImage25: 'gptImage25',
  wp_cats_gptImage2: 'gptImage2',
  wp_cats_nanoBanana3: 'nanoBanana3',
  wp_cats_nanoBananaPro: 'nanoBananaPro',
  wp_cats_seedream5Pro: 'seedream5Pro',
  wp_cats_flux2Pro: 'flux2Pro',
  cats_seedance20: 'seedance20',
  cats_seedance20mini: 'seedance20Mini',
  cats_minimaxh3: 'minimaxH3',
  cats_grokimaginevideo: 'grokImagineVideo',
  cats_grokimaginevideo15: 'grokImagineVideo15',
  cats_klingaiv3: 'klingAiV3',
  cats_klingaiv26: 'klingAiV26',
  cats_wan25: 'wan25',
  cats_wan27: 'wan27',

  // -------------------------------- 路线四：王牌（Wangpai v1）
  wp_wpai_gpt26_flare: 'wp_0e76e79dcdec',
  wp_wpai_gpt25_sunburst: 'wp_4378c00cdfd4',
  wp_wpai_gpt26_sunburst: 'wp_c21fd6502a6b',
  wp_wpai_grok_edit: 'wp_d91ab4e26d0a',
  wp_wpai_gpt25_flare_std: 'wp_162b6f79114f',
  wp_wpai_gpt25_sunburst_std: 'wp_24372b8af647',
  wp_wpai_gpt2: 'gpt-2',
  wp_wpai_gpt25: 'gpt-2-5',
  wp_wpai_gpt26: 'gpt-2-6',
  wp_wpai_banana2: 'banana-2',
  wp_wpai_bananaPro: 'banana-pro',

  // -------------------------------- 路线六：灵境（Lingjing）
  lj_gz_sd2_0_fast_933_480p: '官转GZ-SD2.0-Fast-933-480p',
  lj_jl_minimax_video_h3_768p: 'JL-minimax-video-h3-768p',
  lj_seedance_2_5_flash_720p_c5: 'seedance-2.5-flash-720p-c5',
  lj_seedance_2_5_flash_480p_c5: 'seedance-2.5-flash-480p-c5',
  lj_sd_2_0_mini720p: 'SD-2.0-mini720p',
  lj_gw_seedance_2_0_fast_480p: '官网GW-seedance-2.0-fast-480p',
  lj_gz_sd2_0_fast_933_720p: '官转GZ-SD2.0-Fast-933-720p',
  lj_gz_seedance2_5_720p: '官转GZ-Seedance2.5-720P',
  lj_gw_seedance_2_5_480p: '官网GW-seedance-2.5-480p',
  lj_sd_2_5_480p: '【满血】SD-2.5-480p',
  lj_hw_sd2_5_480p: 'HW-SD2.5-480P',
  lj_seedance_2_5_slow: 'seedance-2.5-slow',
  lj_gz_sd2_0_mini_720p: '官转GZ-SD2.0-Mini-720p',
  lj_gw_seedance_2_0_480p: '官网GW-seedance-2.0-480p',
  lj_gw_seedance_2_5_720p: '官网GW-seedance-2.5-720p',
  lj_db_sd_2_0_fast: 'DB-SD-2.0-Fast',
  lj_hw_sd2_5_720p: 'HW-SD2.5-720P',
  lj_gw_seedance_2_0_720p: '官网GW-seedance-2.0-720p',
  lj_seedance_2_0_fast: 'seedance-2.0-fast竖屏',
  lj_gz_sd2_0_mini_480p: '官转GZ-SD2.0-Mini-480p',
  lj_gz_sd2_0_933_480p: '官转GZ-SD2.0-933-480p',
  lj_gz_sd2_5_flash_720p: '官转GZ-SD2.5-Flash-720p',
  lj_gz_sd2_5_flash_480p: '官转GZ-SD2.5-Flash-480p',
  lj_gz_seedance2_5_480p: '官转GZ-Seedance2.5-480P',
  lj_jl_minimax_video_h3_2k: 'JL-minimax-video-h3-2k',
  lj_wan_3_0_pro: 'wan-3.0-pro',
  lj_sd_2_0_916_mini_l: 'SD-2.0-916-Mini-L',
  lj_seedance_2_5_flash: 'seedance-2.5-flash',
  lj_gw_seedance_2_0_fast_720p: '官网GW-seedance-2.0-fast-720p',
  lj_seedance_2_0_mini: 'seedance-2.0-mini竖屏',
  lj_gz_sd2_0_933_720p: '官转GZ-SD2.0-933-720p',

  // -------------------------------- 路线八：Dragon 视频
  dragon_seedance_1_0_fast: 'seedance-1.0-fast-特价',
  dragon_seedance_1_5_pro: 'seedance-1.5-pro-特价',
  dragon_seedance_2_0_fast_per_call_wide: 'seedance-2.0-fast-per-call-wide-特价',
  dragon_seedance_2_0_fast_per_call: 'seedance-2.0-fast-per-call-特价',
  dragon_seedance_2_0_fast: 'seedance-2.0-fast-特价',
  dragon_seedance_2_0_mini: 'seedance-2.0-mini-特价',
  dragon_seedance_2_0_per_call_max: 'seedance-2.0-per-call-max-特价',
  dragon_seedance_2_0_per_call: 'seedance-2.0-per-call-特价',
  dragon_seedance_2_0: 'seedance-2.0-特价',
  dragon_seedance_2_5_draft: 'seedance-2.5-draft-特价',
  dragon_seedance_2_5_per_call_full: 'seedance-2.5-per-call-full-特价',
  dragon_seedance_2_5_per_call: 'seedance-2.5-per-call-特价',
  dragon_seedance_2_5: 'seedance-2.5-特价',

  // -------------------------------- 路线九：ToAPIs (toapis.cn)
  toapis_seedream_55: 'doubao-seedream-5-5',
  toapis_gpt_26_sunburst: 'gpt-image-2.6-sunburst',
  toapis_gpt_25_sunburst: 'gpt-image-2.5-sunburst',
  toapis_nano_banana_3: 'gemini-nano-banana-3',
  toapis_nano_banana_21: 'gemini-nano-banana-2.1',
  toapis_qwen_30_pro: 'qwen-image-3.0-pro',
  toapis_flux_kontext_pro: 'flux-kontext-pro',
};

export function resolveUpstreamModel(modelId) {
  return OPENAI_MODEL_MAP[modelId] || modelId;
}

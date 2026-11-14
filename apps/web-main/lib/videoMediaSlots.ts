/**
 * 视频素材位的可见性 —— 按所选模型「实际声明的槽位类型」决定。
 *
 * 背景：界面原先固定显示 3 个素材位（2 图 + 1 视频），但实测 16 个王牌视频模型里
 * 有 6 个根本没有视频槽位（`videoUrl` 数量为 0）。选了这类模型时，用户上传的视频
 * 会在提交阶段被静默丢弃 —— 白传一次，还误以为参考视频生效了。
 */

type SlotLike = { kind: string };
type InputLike = { type: string };

/** 素材位类型 → 模型 inputs 里对应的字段类型 */
const SLOT_INPUT_TYPE: Record<string, string> = {
  image: 'imageUrl',
  video: 'videoUrl',
};

/**
 * 过滤出该模型支持的素材位。
 * `inputs` 为空（模型尚未加载）时返回全部，避免界面在加载过程中闪动。
 */
export function pickAvailableMediaSlots<T extends SlotLike>(slots: T[], inputs?: InputLike[]): T[] {
  if (!inputs?.length) return slots;
  return slots.filter((slot) => {
    const wanted = SLOT_INPUT_TYPE[slot.kind];
    // 未知类型一律保留，宁可多显示也不要误藏
    if (!wanted) return true;
    return inputs.some((input) => input.type === wanted);
  });
}

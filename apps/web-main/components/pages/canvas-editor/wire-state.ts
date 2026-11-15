// 画布端口的实时指针状态（屏幕坐标），供节点组件逐帧读取。
// 放在模块级是为了避免每帧通过 React state 触发重渲染。
export const wirePointer = { cx: -99999, cy: -99999 };

/** 是否正在拖拽连线（由画布的 onConnectStart/onConnectEnd 维护）。 */
export const wireDragging = { live: false };

/** 输出口圆点的实时位置（流坐标），拖拽连线时线要画到这儿，而不是画到鼠标。 */
export const wireOutFlow = { x: 0, y: 0, live: false };

export const wireCfg = {
  lz: 170,
  rz: 220,
  follow: 0.14,
  mag: 0.25,
  fade: 0.18,
  ps: 20,
  glow: 18,
  acc: '#e0409a',
  drag: 1,
};

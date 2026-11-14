/**
 * 目录热重载：管理台导入上游模型后，把 models.json 重新读进内存里的 MODELS 数组。
 * MODELS 是同一个数组引用（被各路由闭包持有），所以原地 splice 即可让新模型立刻可用，
 * 不需要重启 API。
 */
let reloadFn = null;

export function registerCatalogReload(fn) {
  reloadFn = fn;
}

export function requestCatalogReload() {
  try {
    return reloadFn ? reloadFn() : 0;
  } catch {
    return 0;
  }
}

# 抓取数据的来源与已知偏差

## assets-items.json

素材库页（`/assets`）的 99 条作品记录，从官方站抓取（`page: "assets"`）。字段保留原样：
`id` / `kind` / `media` / `video` / `title` / `model` / `modelTitle` / `date` / `dateLabel` / `expiry` / `favourite`。

**唯一的改动：`media` 字段的图片地址。** 原值是 99 个不同的
`/media-cache/<64位sha256>.webp`；这些文件在官方站上**已经全部 404**
（实测 `https://wangpaiai.com/media-cache/59dec3b0….webp` 返回 404，
所以没法下载补齐——不是本仓库漏抓）。

现在这 99 条的 `media` 指向 `apps/var/media-cache/` 里实际存在的 10 张 png，按下标循环分配。
效果是页面不再刷 404、列表布局和缩略图比例都正常，但**同一张图会在列表里重复出现**。

要还原真实图的话：拿到原图后放进 `apps/var/media-cache/`，把对应条目的 `media`
改回 `/media-cache/<hash>.webp` 即可，前端不用动（`AssetsGrid.tsx:248` 直接读 `item.media`）。

## 为什么放在 data/ 而不是直接写进组件

`assets-items.json` 被 `AssetsContent.tsx` 与 `AssetsGrid.tsx` 读，也用于详情弹窗与下载按钮
（`data-asset-media`）。放进 `data/` 是为了让「抓取数据」和「手写组件」分开——重新抓一次只换这个文件。

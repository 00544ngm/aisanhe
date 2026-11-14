import { describe, expect, test } from "vitest";

import {
    VIDEO_SECONDS_MAX,
    VIDEO_SECONDS_MIN,
    clampVideoSeconds,
    computeMediaSize,
    computeVideoSize,
    imageSizePresets,
    inferMediaRatio,
    inferMediaScale,
    inferVideoRatio,
    normalizeMediaScale,
    parseAspectRatio,
    parsePixelSize,
    parseVideoResolution,
    readMediaDimensions,
    readVideoDimensions,
} from "../src/lib/media-size";

// 这些函数决定「用户选了 2K + 16:9，实际提交给模型的尺寸是多少」。
// 写错一个分支不会崩，只会让请求悄悄降级成 1024x1024 —— 那类 bug 只能靠断言抓。

describe("parsePixelSize", () => {
    test("解析常规像素串", () => {
        expect(parsePixelSize("1024x768")).toEqual({ width: 1024, height: 768 });
    });

    test("大写 X 也认", () => {
        expect(parsePixelSize("1536X864")).toEqual({ width: 1536, height: 864 });
    });

    test("带空格 / 缺边长 / 非数字一律 null", () => {
        expect(parsePixelSize("1024 x 768")).toBeNull();
        expect(parsePixelSize("1024x")).toBeNull();
        expect(parsePixelSize("axb")).toBeNull();
        expect(parsePixelSize("")).toBeNull();
    });

    test("没有做 0 值防护：0x0 会解出 0", () => {
        // 记录现状而不是「应该」：调用方靠 readMediaDimensions 的兜底路径处理。
        expect(parsePixelSize("0x0")).toEqual({ width: 0, height: 0 });
    });
});

describe("parseAspectRatio", () => {
    test("整数比", () => {
        expect(parseAspectRatio("16:9")).toEqual({ width: 16, height: 9 });
    });

    test("小数比", () => {
        expect(parseAspectRatio("1.5:1")).toEqual({ width: 1.5, height: 1 });
    });

    test("任一边为 0 视为无效", () => {
        expect(parseAspectRatio("0:1")).toBeNull();
        expect(parseAspectRatio("16:0")).toBeNull();
    });

    test("多冒号 / 空串无效", () => {
        expect(parseAspectRatio("16:9:1")).toBeNull();
        expect(parseAspectRatio("")).toBeNull();
    });
});

describe("normalizeMediaScale", () => {
    test("数字别名归一到 k 档", () => {
        expect(normalizeMediaScale("2048")).toBe("2k");
        expect(normalizeMediaScale("3840")).toBe("4k");
    });

    test("大小写与空白无关", () => {
        expect(normalizeMediaScale(" 4K ")).toBe("4k");
    });

    test("未知值回落 1k，auto 保留", () => {
        expect(normalizeMediaScale("8k")).toBe("1k");
        expect(normalizeMediaScale("auto")).toBe("auto");
        expect(normalizeMediaScale(undefined)).toBe("1k");
    });
});

describe("inferMediaScale", () => {
    test("已存 scale 优先于 size", () => {
        expect(inferMediaScale("1024x1024", "4k")).toBe("4k");
    });

    test("preset 命中时按 preset 归属", () => {
        expect(inferMediaScale("1024x1024")).toBe("1k");
        expect(inferMediaScale("1536x864")).toBe("1k");
        expect(inferMediaScale("2048x1152")).toBe("2k");
        expect(inferMediaScale("3840x2160")).toBe("4k");
    });

    test("preset 未命中时按长边分档", () => {
        expect(inferMediaScale("3000x3000")).toBe("2k"); // 3000 < 3072
        expect(inferMediaScale("4000x4000")).toBe("4k"); // ≥ 3072
        expect(inferMediaScale("800x600")).toBe("1k"); // < 1536
    });

    test("空串 / auto / 比例串都判 auto", () => {
        expect(inferMediaScale("")).toBe("auto");
        expect(inferMediaScale("auto")).toBe("auto");
        expect(inferMediaScale("16:9")).toBe("auto");
    });
});

describe("inferMediaRatio", () => {
    test("标准值直接返回", () => {
        expect(inferMediaRatio("16:9")).toBe("16:9");
        expect(inferMediaRatio("auto")).toBe("auto");
    });

    test("像素串按最接近的档位归位", () => {
        expect(inferMediaRatio("1024x768")).toBe("4:3");
        expect(inferMediaRatio("1920x1080")).toBe("16:9");
        expect(inferMediaRatio("1080x1920")).toBe("9:16");
        expect(inferMediaRatio("2048x2048")).toBe("1:1");
    });

    test("解析不出来时用 fallback", () => {
        expect(inferMediaRatio("garbage")).toBe("1:1");
        expect(inferMediaRatio("garbage", "16:9")).toBe("16:9");
    });
});

describe("computeMediaSize", () => {
    test("查预设表", () => {
        expect(computeMediaSize("1k", "4:3")).toBe("1024x768");
        expect(computeMediaSize("2k", "16:9")).toBe("2048x1152");
        expect(computeMediaSize("4k", "1:1")).toBe("2880x2880");
    });

    test("非法 scale 先归一", () => {
        expect(computeMediaSize("8k", "1:1")).toBe("1024x1024");
        expect(computeMediaSize("2048", "1:1")).toBe("2048x2048");
    });

    test("auto 的两种方向", () => {
        expect(computeMediaSize("2k", "auto")).toBe("auto");
        expect(computeMediaSize("auto", "16:9")).toBe("16:9");
    });

    test("每个 ratio 在三档 scale 下都有预设（漏一行就会返回 undefined）", () => {
        const ratios = Object.keys(imageSizePresets["1k"]);
        for (const scale of Object.keys(imageSizePresets)) {
            for (const ratio of ratios) {
                expect(imageSizePresets[scale][ratio], `${scale}/${ratio}`).toMatch(/^\d+x\d+$/);
            }
        }
    });
});

describe("readMediaDimensions", () => {
    test("能解析 size 就直接用", () => {
        expect(readMediaDimensions("640x480", "1k", "1:1")).toEqual({ width: 640, height: 480 });
    });

    test("size 为空时按 scale + ratio 计算", () => {
        expect(readMediaDimensions("", "1k", "16:9")).toEqual({ width: 1536, height: 864 });
    });

    test("auto 走 1k / 1:1 兜底，而不是返回 0", () => {
        expect(readMediaDimensions("", "auto", "auto")).toEqual({ width: 1024, height: 1024 });
    });
});

describe("clampVideoSeconds", () => {
    test("正常值原样返回", () => {
        expect(clampVideoSeconds("10")).toBe("10");
    });

    test("夹到 [4, 30]", () => {
        expect(clampVideoSeconds("3")).toBe(String(VIDEO_SECONDS_MIN));
        expect(clampVideoSeconds("60")).toBe(String(VIDEO_SECONDS_MAX));
        expect(clampVideoSeconds("-5")).toBe(String(VIDEO_SECONDS_MIN));
    });

    test("非法输入回落 6 秒", () => {
        expect(clampVideoSeconds("abc")).toBe("6");
        expect(clampVideoSeconds("")).toBe("6");
    });

    test("小数向下取整", () => {
        expect(clampVideoSeconds("10.9")).toBe("10");
    });
});

describe("parseVideoResolution", () => {
    test("low / auto / high / medium 的映射", () => {
        expect(parseVideoResolution("low")).toBe("480");
        expect(parseVideoResolution("auto")).toBe("720");
        expect(parseVideoResolution("high")).toBe("720");
        expect(parseVideoResolution("medium")).toBe("720");
    });

    test("带 p 后缀与纯数字都认", () => {
        expect(parseVideoResolution("1080p")).toBe("1080");
        expect(parseVideoResolution("720P")).toBe("720");
        expect(parseVideoResolution("1080")).toBe("1080");
    });

    test("0 与非法值回落 720", () => {
        expect(parseVideoResolution("0")).toBe("720");
        expect(parseVideoResolution("abc")).toBe("720");
        expect(parseVideoResolution(undefined)).toBe("720");
    });
});

describe("computeVideoSize", () => {
    test("横屏：短边为分辨率、长边按比例放大", () => {
        expect(computeVideoSize("720", "16:9")).toBe("1280x720");
        expect(computeVideoSize("480", "21:9")).toBe("1120x480");
    });

    test("竖屏翻转宽高", () => {
        expect(computeVideoSize("720", "9:16")).toBe("720x1280");
    });

    test("正方形", () => {
        expect(computeVideoSize("720", "1:1")).toBe("720x720");
    });

    test("偶数取整（编码器要求宽高为偶数）", () => {
        const [w, h] = computeVideoSize("480", "21:9").split("x").map(Number);
        expect(w % 2).toBe(0);
        expect(h % 2).toBe(0);
    });

    test("auto / 非法 ratio 返回 auto", () => {
        expect(computeVideoSize("720", "auto")).toBe("auto");
        expect(computeVideoSize("720", "weird")).toBe("auto");
    });
});

describe("readVideoDimensions", () => {
    test("能解析 size 就直接用", () => {
        expect(readVideoDimensions("1280x720", "720", "16:9")).toEqual({ width: 1280, height: 720 });
    });

    test("size 为空时按分辨率与比例计算", () => {
        expect(readVideoDimensions("", "720", "16:9")).toEqual({ width: 1280, height: 720 });
    });

    test("ratio 为 auto 时按 16:9 兜底", () => {
        expect(readVideoDimensions("", "720", "auto")).toEqual({ width: 1280, height: 720 });
    });
});

describe("inferVideoRatio", () => {
    test("标准值直接返回", () => {
        expect(inferVideoRatio("16:9")).toBe("16:9");
        expect(inferVideoRatio("auto")).toBe("auto");
    });

    test("像素串按最接近档位归位", () => {
        expect(inferVideoRatio("1920x1080")).toBe("16:9");
        expect(inferVideoRatio("1080x1920")).toBe("9:16");
    });

    test("解析失败回落 16:9", () => {
        expect(inferVideoRatio("garbage")).toBe("16:9");
    });
});

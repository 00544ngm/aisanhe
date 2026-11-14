import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, test } from "vitest";

import { DICT } from "../content";

// content.ts 是全站文案字典（两套语言逐条手抄自线上 bundle）。
// 它的问题不会抛异常 —— 漏一个 key 就是某个语言下某处空白。
// 这里用「结构对齐 + 引用存在性」把它们变成可断言的。

const PUBLIC_DIR = path.resolve(__dirname, "..", "..", "public");

type Json = unknown;

/** 收集所有对象键路径（数组按元素展开但去掉下标，避免两语言条目数不同时误报）。 */
function keyPaths(value: Json, prefix = "", out = new Set<string>()) {
    if (Array.isArray(value)) {
        for (const item of value) keyPaths(item, prefix, out);
        return out;
    }
    if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value as Record<string, Json>)) {
            const next = prefix ? `${prefix}.${key}` : key;
            out.add(next);
            keyPaths(child, next, out);
        }
        return out;
    }
    return out;
}

/** 收集所有字符串叶子：[路径, 值]。 */
function stringLeaves(value: Json, prefix = "", out: Array<[string, string]> = []) {
    if (typeof value === "string") {
        out.push([prefix, value]);
        return out;
    }
    if (Array.isArray(value)) {
        for (const item of value) stringLeaves(item, prefix, out);
        return out;
    }
    if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value as Record<string, Json>)) {
            stringLeaves(child, prefix ? `${prefix}.${key}` : key, out);
        }
    }
    return out;
}

const LANGS = Object.keys(DICT);
const dict = DICT as unknown as Record<string, Json>;

describe("DICT 结构", () => {
    test("恰好两种语言", () => {
        expect(LANGS.sort()).toEqual(["English", "中文"]);
    });

    test("两套语言的键路径完全一致（漏抄一个 key 就是某语言下空白）", () => {
        const base = keyPaths(dict[LANGS[0]]);
        for (const lang of LANGS.slice(1)) {
            const other = keyPaths(dict[lang]);
            const missing = [...base].filter((k) => !other.has(k));
            const extra = [...other].filter((k) => !base.has(k));
            expect({ lang, missing, extra }).toEqual({ lang, missing: [], extra: [] });
        }
    });

    test("没有空字符串文案", () => {
        const blanks: string[] = [];
        for (const lang of LANGS) {
            for (const [p, v] of stringLeaves(dict[lang])) {
                // href / iconKey 之类允许以 # 或空开头，这里只拦「本该有文字却空着」
                if (v === "" && !p.endsWith("href")) blanks.push(`${lang}.${p}`);
            }
        }
        expect(blanks).toEqual([]);
    });

    test("所有 href 都是站内路径或锚点", () => {
        const bad: string[] = [];
        for (const lang of LANGS) {
            for (const [p, v] of stringLeaves(dict[lang])) {
                if (!p.endsWith("href")) continue;
                if (!v.startsWith("/") && !v.startsWith("#")) bad.push(`${lang}.${p}=${v}`);
            }
        }
        expect(bad).toEqual([]);
    });

    test("所有 iconKey 都是非空小写标识", () => {
        const bad: string[] = [];
        for (const lang of LANGS) {
            for (const [p, v] of stringLeaves(dict[lang])) {
                if (!p.endsWith("iconKey")) continue;
                if (!/^[a-z0-9-]+$/.test(v)) bad.push(`${lang}.${p}=${v}`);
            }
        }
        expect(bad).toEqual([]);
    });
});

describe("DICT 站内链接", () => {
    test("导航与页脚里没有指向不存在路由的裸路径形态", () => {
        // 只校验形态（必须以 / 开头且不含空格），具体路由存在性由 scripts/route-check.ps1 负责。
        for (const lang of LANGS) {
            for (const [p, v] of stringLeaves(dict[lang])) {
                if (!p.endsWith("href")) continue;
                expect(v, `${lang}.${p}`).not.toMatch(/\s/);
            }
        }
    });

    test("页脚每栏都有标题与至少一条链接", () => {
        for (const lang of LANGS) {
            const footer = (dict[lang] as { footer?: { columns?: Array<{ heading: string; links: unknown[] }> } }).footer;
            if (!footer?.columns) continue;
            for (const col of footer.columns) {
                expect(col.heading.trim(), `${lang} 页脚栏标题`).not.toBe("");
                expect(col.links.length, `${lang} 页脚栏 ${col.heading}`).toBeGreaterThan(0);
            }
        }
    });
});

describe("模型预览素材", () => {
    test("cards 引用的预览文件都真实存在（否则模型卡片是黑框）", () => {
        const missing: string[] = [];
        for (const lang of LANGS) {
            const cards = (dict[lang] as { cards?: Array<{ name: string; preview: string }> }).cards;
            if (!cards) continue;
            for (const card of cards) {
                const file = path.join(PUBLIC_DIR, card.preview.replace(/^\//, ""));
                if (!existsSync(file)) missing.push(`${lang}/${card.name}: ${card.preview}`);
            }
        }
        expect(missing).toEqual([]);
    });

    test("每张卡片都有名称、图标键与预览类型", () => {
        const bad: string[] = [];
        for (const lang of LANGS) {
            const cards = (dict[lang] as { cards?: Array<Record<string, string>> }).cards;
            if (!cards) continue;
            for (const card of cards) {
                if (!card.name || !card.iconKey || card.previewType !== "video") bad.push(`${lang}/${card.name ?? "?"}`);
            }
        }
        expect(bad).toEqual([]);
    });
});

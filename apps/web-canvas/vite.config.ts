import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { parseChangelog } from "./src/lib/release";

const webDir = dirname(fileURLToPath(import.meta.url));
const localVersion = readFileSync(resolve(webDir, "../VERSION"), "utf8").trim() || "dev";
const localChangelog = readFileSync(resolve(webDir, "../CHANGELOG.md"), "utf8");

// Expose /plugins/index.json with local plugin files from public/plugins.
// The frontend can discover and list them when enabled; development reads the directory live, while builds emit a static registry.
function localPluginsManifest(): Plugin {
    const pluginsDir = resolve(webDir, "public/plugins");
    const listLocalPlugins = () => {
        try {
            return readdirSync(pluginsDir)
                .filter((file) => file.endsWith(".js"))
                .sort()
                .map((file) => `/plugins/${file}`);
        } catch {
            return [];
        }
    };
    return {
        name: "local-plugins-manifest",
        configureServer(server) {
            server.middlewares.use("/plugins/index.json", (_req, res) => {
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify(listLocalPlugins()));
            });
        },
        generateBundle() {
            this.emitFile({ type: "asset", fileName: "plugins/index.json", source: JSON.stringify(listLocalPlugins()) });
        },
    };
}

export default defineConfig({
    base: process.env.VITE_BASE || "/",
    plugins: [react(), localPluginsManifest()],
    resolve: {
        alias: {
            "@": resolve(webDir, "src"),
        },
    },
    define: {
        __APP_VERSION__: JSON.stringify(localVersion),
        __APP_RELEASES__: JSON.stringify(parseChangelog(localChangelog)),
    },
    build: {
        // 实测对比（同一份代码）：
        //   拆分前   单 chunk 3,764.63 kB / gzip 1,193.08 kB —— 首屏必须等这 3.7MB 全部下完
        //   拆分后   最大块   916.33 kB / gzip   306.56 kB —— 关键路径缩短约 75%，各块可并行下载，
        //                                                       且升级单个大库时只有对应块缓存失效
        // 剩下两块（vendor-misc 916KB / index 906KB）不宜再切：
        //   vendor-misc 是 antd 生态的细碎散件，继续切只会变成几十个小文件、请求数反升；
        //   index 是业务代码本身，要再降只能上路由级懒加载（放到 P3 画布改造一起做）。
        chunkSizeWarningLimit: 950,
        rollupOptions: {
            output: {
                // 顺序很重要：先匹配更具体的前缀（@ant-design/pro-components 必须排在 antd 之前），
                // 否则会被前一条规则整片吞掉，拆了等于没拆。
                manualChunks(id) {
                    if (!id.includes("node_modules")) return undefined;
                    const p = id.replace(/\\/g, "/");
                    if (/\/node_modules\/(react|react-dom|scheduler)\//.test(p)) return "vendor-react";
                    if (/\/node_modules\/@ant-design\/pro-components\//.test(p)) return "vendor-pro";
                    if (/\/node_modules\/(antd|@ant-design|rc-[^/]+)\//.test(p)) return "vendor-antd";
                    if (/\/node_modules\/(@codemirror|@lezer|@uiw)\//.test(p)) return "vendor-editor";
                    if (/\/node_modules\/(streamdown|react-markdown|remark[^/]*|unified|micromark[^/]*|shiki|hast[^/]*|mdast[^/]*|motion|framer-motion)\//.test(p)) return "vendor-rich";
                    if (/\/node_modules\/(prismjs|refractor|highlight\.js|lowlight)\//.test(p)) return "vendor-highlight";
                    if (/\/node_modules\/(@tanstack|i18next|react-i18next)\//.test(p)) return "vendor-data";
                    if (/\/node_modules\/(@radix-ui|radix-ui|lucide-react|class-variance-authority|tailwind-merge|clsx|tw-animate-css)\//.test(p)) return "vendor-ui";
                    if (/\/node_modules\/(@xyflow|zustand|immer|nanoid|localforage|fflate|file-saver|axios|copy-to-clipboard|dayjs)\//.test(p)) return "vendor-utils";
                    return "vendor-misc";
                },
            },
        },
    },
});

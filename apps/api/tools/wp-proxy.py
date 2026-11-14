#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
王牌 API 本地转发代理（解决 Cloudflare TLS 指纹拦截）

背景
----
同一台机器、同一把 key、同一组 header，实测结果：

    Python urllib   → 200  33 个模型   ✅
    curl.exe        → 403  Cloudflare HTML
    Node fetch      → 403  Cloudflare HTML

差别不在 header，而在 **TLS ClientHello 指纹**（JA3/JA4）。Cloudflare 的
Bot Management 只放行了 Python 的握手特征，Node(undici) 和 curl 都被判为
非浏览器客户端。

方案
----
用 Python 起一个只监听 127.0.0.1 的小代理，Node 后端把出站请求打到它上面，
由它用 Python 的 TLS 栈去访问 https://wangpaiai.com。

用法
----
    python impl/tools/wp-proxy.py --port 3299

后端把 provider.base_url 指向 http://127.0.0.1:3299/api/v1 即可，其余逻辑不变。

安全
----
  - 只监听 127.0.0.1
  - 只转发 /api/ 开头的路径到王牌的固定域名，不允许任意目标
  - 不透传客户端的 authorization 之外的自定义头，统一用固定的浏览器指纹
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

UPSTREAM = os.environ.get("WANGPAI_UPSTREAM", "https://wangpaiai.com").rstrip("/")

# 与实测能通过的组合一致
BROWSER_HEADERS = {
    "user-agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
    ),
    "accept": "application/json, text/plain, */*",
    "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
    "origin": "https://wangpaiai.com",
    "referer": "https://wangpaiai.com/",
}

# 允许透传的请求头（其余丢弃）
PASS_HEADERS = {"authorization", "content-type", "idempotency-key", "accept"}

HOP_BY_HOP = {
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailers", "transfer-encoding", "upgrade", "host", "content-length",
}


class ProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # 静音默认访问日志，改为精简输出
        sys.stderr.write(f"[wp-proxy] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}\n")

    # ------------------------------------------------------------------ 工具
    def _read_body(self) -> bytes:
        n = int(self.headers.get("content-length") or 0)
        return self.rfile.read(n) if n > 0 else b""

    def _build_headers(self, extra: dict) -> dict:
        h = dict(BROWSER_HEADERS)
        h.update(extra)
        for k in list(h):
            if k.lower() in HOP_BY_HOP:
                h.pop(k, None)
        return h

    def _forward(self, method: str) -> None:
        path = self.path
        # 上游返回的 resultUrl 是 /media-cache/xxx，下载也必须走代理，
        # 否则 Node 的 TLS 指纹会被 Cloudflare 挡（403）。
        ALLOWED_PREFIX = ("/api/", "/media-cache/", "/image/", "/media/", "/uploads/")
        if not path.startswith(ALLOWED_PREFIX):
            self.send_error(404, "only /api/*, /media-cache/*, /image/*, /media/*, /uploads/* are proxied")
            return

        url = UPSTREAM + path
        body = self._read_body()

        headers = {}
        for k, v in self.headers.items():
            if k.lower() in PASS_HEADERS:
                headers[k] = v
        headers = self._build_headers(headers)

        req = urllib.request.Request(url, data=body if body else None, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                payload = resp.read()
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() not in HOP_BY_HOP:
                        self.send_header(k, v)
                self.send_header("content-length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
        except urllib.error.HTTPError as e:
            payload = e.read()
            self.send_response(e.code)
            for k, v in e.headers.items():
                if k.lower() not in HOP_BY_HOP:
                    self.send_header(k, v)
            self.send_header("content-length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as e:  # noqa: BLE001
            msg = json.dumps({"error": f"proxy failure: {e}"}).encode()
            self.send_response(502)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)

    # ------------------------------------------------------------------ 路由
    def do_GET(self):
        self._forward("GET")

    def do_POST(self):
        self._forward("POST")

    def do_PUT(self):
        self._forward("PUT")

    def do_PATCH(self):
        self._forward("PATCH")

    def do_DELETE(self):
        self._forward("DELETE")

    def do_HEAD(self):
        self._forward("HEAD")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(os.environ.get("WP_PROXY_PORT", "3299")))
    ap.add_argument("--host", default="127.0.0.1")
    args = ap.parse_args()

    srv = ThreadingHTTPServer((args.host, args.port), ProxyHandler)
    print(f"[wp-proxy] listening on http://{args.host}:{args.port}  → {UPSTREAM}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("[wp-proxy] stopped", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())

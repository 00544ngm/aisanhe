'use client';
import { notify } from '@/lib/dialog';

import * as React from 'react';
import { useRouter } from 'next/navigation';

/**
 * `/chat` 的交互接线（**等价实现**）。
 *
 * 线上对话走模型服务，响应不可观测；复刻版的对话与消息在 `chat_conversations` /
 * `chat_messages` 里**真实持久化**，助手回复由后端本地规则生成并明确标注
 * （见 server.js 的 `localAssistantReply`）。
 *
 * 这里负责：
 *   - 输入 → 启用发送按钮（空内容时按钮保持 disabled，与线上捕获一致）
 *   - 发送（Enter 或点按钮）：没有活跃会话先建一个 → 追加消息 → 跳到该会话
 *   - 新建对话 / 侧栏切换会话（走 `?c=<id>`）
 */
export function ChatSend({ activeId = null }: { activeId?: string | null }) {  const router = useRouter();

  React.useEffect(() => {
    let busy = false;
    const input = () => document.getElementById('chat-input') as HTMLElement | null;
    const sendBtn = () => document.getElementById('chat-send') as HTMLButtonElement | null;

    const post = async (path: string, body: unknown) => {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data;
    };

    const fileInput = document.querySelector<HTMLInputElement>('.chat-composer input[type="file"]');
    let attachments: Array<{ url: string; name: string; mime: string }> = [];
    const onFiles = async () => {
      const files = Array.from(fileInput?.files || []).slice(0, 4);
      if (!files.length || busy) return;
      busy = true;
      try {
        for (const file of files) {
          const res = await fetch(`/api/upload?purpose=reference&name=${encodeURIComponent(file.name)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/octet-stream' },
            body: await file.arrayBuffer(),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
          attachments.push({ url: data.url, name: file.name, mime: data.mime || file.type });
        }
      } catch (err: any) {
        await notify(`图片上传失败：${err?.message || err}`);
      } finally {
        busy = false;
        sync();
      }
    };
    fileInput?.addEventListener('change', onFiles);

    // 内容为空时发送按钮保持 disabled
    const sync = () => {
      const b = sendBtn();
      if (b) b.disabled = busy || !((input()?.textContent ?? '').trim());
    };
    sync();
    const el = input();
    el?.addEventListener('input', sync);
    el?.addEventListener('keyup', sync);

    // ---- 流式渲染：在服务端渲染的气泡列表里追加两条临时气泡，done 后由 refresh 接管 ----
    const ensureList = (): HTMLElement | null => {
      const thread = document.querySelector<HTMLElement>('.chat-thread');
      if (!thread) return null;
      let list = thread.querySelector<HTMLElement>('[data-chat-list]');
      if (!list) {
        thread.querySelector<HTMLElement>('.chat_welcomeHeading__hI5mr')?.style.setProperty('display', 'none');
        list = document.createElement('div');
        list.setAttribute('data-chat-list', '1');
        list.style.cssText = 'display:grid;gap:22px;width:100%;padding-top:4px';
        thread.appendChild(list);
      }
      return list;
    };

    const appendBubble = (list: HTMLElement, role: 'user' | 'assistant', text: string) => {
      const mine = role === 'user';
      const row = document.createElement('div');
      row.dataset.role = role;
      row.dataset.stream = '1';
      // 标记为临时气泡：结束后统一清掉，避免 React 不管这些节点导致残留
      row.dataset.chatTemp = '1';
      row.style.cssText = `display:flex;gap:10px;align-items:flex-start;justify-content:${mine ? 'flex-end' : 'flex-start'}`;

      const avatar = document.createElement('div');
      avatar.setAttribute('aria-hidden', 'true');
      avatar.style.cssText = mine
        ? 'flex:0 0 auto;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;color:#5f636b;background:#f1f2f5;border:1px solid #e6e8ec'
        : 'flex:0 0 auto;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;color:#fff;background:linear-gradient(135deg,#ff58ae,#8b5cf6)';
      avatar.textContent = mine ? '我' : 'AI';
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:grid;gap:6px;max-width:min(660px,78%);min-width:0';
      const head = document.createElement('div');
      head.style.cssText = `display:flex;gap:8px;align-items:baseline;justify-content:${mine ? 'flex-end' : 'flex-start'};font-size:12px;color:#8b8f98`;
      const who = document.createElement('span');
      who.style.cssText = 'font-weight:600;color:#5f636b';
      // 与服务端气泡保持一致：用页面上的用户名（「早上好，XXX」），避免刷新后「我」突然变成昵称
      const greet = document
        .querySelector<HTMLElement>('.chat_welcomeTitle__z8iIX')
        ?.textContent?.trim();
      const nick = mine ? greet?.replace(/^[^，,]*[，,]\s*/, '') || '我' : 'AI 助手';
      who.textContent = nick;
      const when = document.createElement('span');
      when.textContent = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      head.append(who, when);
      if (mine) avatar.textContent = nick.slice(0, 1);

      const box = document.createElement('div');
      box.style.cssText = [
        'display:grid', 'gap:8px', 'padding:11px 15px', 'font-size:14px', 'color:#1f2126',
        'word-break:break-word', 'white-space:pre-wrap', 'line-height:1.8',
        `border-radius:${mine ? '14px 14px 4px 14px' : '4px 14px 14px 14px'}`,
        `background:${mine ? '#ffe9f4' : '#f6f7f9'}`,
        `border:1px solid ${mine ? '#ffd0e6' : '#eceef2'}`,
        'box-shadow:0 1px 2px rgba(16,24,40,.04)',
      ].join(';');
      box.textContent = text;

      wrap.append(head, box);
      if (mine) row.append(wrap, avatar);
      else row.append(avatar, wrap);
      list.appendChild(row);
      const area = document.querySelector<HTMLElement>('.chat_threadArea__0StVR');
      if (area) area.scrollTop = area.scrollHeight;
      return box;
    };

    // 收尾：删掉本轮手动插入的临时气泡（以及临时列表），再交给 router.refresh() 用服务端数据重建，
    // 否则这些节点不在 React 树里、刷新后不会被移除，会留下「正在思考…」的残影。
    const clearTemps = () => {
      document
        .querySelectorAll('.chat-thread [data-chat-temp],.chat-thread [data-chat-final]')
        .forEach((n) => n.remove());
      const list = document.querySelector<HTMLElement>('.chat-thread [data-chat-list]');
      if (list && !list.children.length) {
        list.remove();
        document
          .querySelector<HTMLElement>('.chat_threadArea__0StVR .chat_welcomeHeading__hI5mr')
          ?.style.removeProperty('display');
      }
    };

    // 等 React 把服务端消息渲染出来（用回答开头做标记），再删临时气泡：
    // 先删后刷会出现「空一下再出现」的闪动，等新内容就位再删则画面连续。
    const waitForServerRow = (marker: string) =>
      new Promise<void>((resolve) => {
        const thread = document.querySelector<HTMLElement>('.chat-thread');
        if (!thread || !marker) return resolve();
        const hit = () =>
          Array.from(thread.querySelectorAll<HTMLElement>('[data-role="assistant"]:not([data-chat-temp])')).some(
            (n) => n.innerText.includes(marker),
          );
        if (hit()) return resolve();
        const obs = new MutationObserver(() => {
          if (hit()) {
            obs.disconnect();
            resolve();
          }
        });
        obs.observe(thread, { childList: true, subtree: true, characterData: true });
        setTimeout(() => {
          obs.disconnect();
          resolve();
        }, 2500);
      });

    const send = async () => {
      const text = (input()?.textContent ?? '').trim();
      if (!text || busy) return;
      busy = true;
      let ok = false;
      let acc = '';
      try {
        let cid = activeId;
        if (!cid) {
          const created = await post('/api/chat/conversations', {
            title: text.slice(0, 40),
            model: window.localStorage.getItem('wangpai.chat.model') || undefined,
          });
          cid = created.conversation.id;
          window.history.replaceState(null, '', `/chat?c=${cid}`);
        }
        if (input()) input()!.textContent = '';
        sync();

        const list = ensureList();
        if (list) appendBubble(list, 'user', text);
        const box = list ? appendBubble(list, 'assistant', '') : null;
        // 上游首包可能要几百毫秒，先给个占位，避免气泡空白像是没发出去
        if (box) {
          box.textContent = '正在思考…';
          box.style.opacity = '0.55';
        }

        const res = await fetch(`/api/chat/conversations/${cid}/messages/stream`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ content: text, attachments }),
        });
        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as any;
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        attachments = [];
        if (fileInput) fileInput.value = '';

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            const chunk = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const line = chunk.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            let event: any;
            try {
              event = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }
            if (event.type === 'delta') {
              acc += event.text;
              if (box) {
                box.style.opacity = '1';
                box.textContent = acc;
              }
              const area = document.querySelector<HTMLElement>('.chat_threadArea__0StVR');
              if (area) area.scrollTop = area.scrollHeight;
            } else if (event.type === 'fallback') {
              if (box && !acc) {
                box.style.opacity = '1';
                box.textContent = '上游暂时不可用，正在用本地规则回复…';
              }
            } else if (event.type === 'done') {
              if (box && event.message?.content) {
                box.style.opacity = '1';
                box.textContent = event.message.content;
              }
            } else if (event.type === 'error') {
              throw new Error(event.error || '生成失败');
            }
          }
        }
        ok = true;
      } catch (err: any) {
        await notify(`发送失败：${err?.message || err}`);
      } finally {
        if (ok) {
          // 等 React 把服务端消息渲染出来再删临时气泡：先删后刷会「空一下再出现」，
          // 现在新内容先就位、临时节点下一帧移除，画面连续不闪。
          const marker = acc.slice(0, 6);
          router.refresh();
          await waitForServerRow(marker);
          clearTemps();
        } else {
          clearTemps();
          router.refresh();
        }
        busy = false;
        sync();
      }
    };

    const onSendClick = (e: Event) => {
      e.preventDefault();
      void send();
    };
    sendBtn()?.addEventListener('click', onSendClick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void send();
      }
    };
    el?.addEventListener('keydown', onKeyDown);

    // 新建对话
    const onNew = async (e: Event) => {
      e.preventDefault();
      try {
        const r = await post('/api/chat/conversations', {
          model: window.localStorage.getItem('wangpai.chat.model') || undefined,
        });
        router.push(`/chat?c=${r.conversation.id}`);
        router.refresh();
      } catch (err: any) {
        await notify(`新建失败：${err?.message || err}`);
      }
    };
    const newBtn = document.getElementById('chat-new');
    newBtn?.addEventListener('click', onNew);

    return () => {
      el?.removeEventListener('input', sync);
      el?.removeEventListener('keyup', sync);
      el?.removeEventListener('keydown', onKeyDown);
      fileInput?.removeEventListener('change', onFiles);
      sendBtn()?.removeEventListener('click', onSendClick);
      newBtn?.removeEventListener('click', onNew);
    };
  }, [router, activeId]);

  return null;
}

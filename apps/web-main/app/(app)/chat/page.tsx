import { cookies } from 'next/headers';
import { resolveSession, backendGet } from '@/lib/server-data';
import { ChatContent } from '@/components/pages/ChatContent';
import { ChatInteractive } from '@/components/pages/ChatInteractive';
import { ChatSend } from '@/components/pages/ChatSend';
import { ChatControls } from '@/components/pages/ChatControls';

/**
 * /chat（AI 助手）
 *
 * 布局来自线上路由的 hydrated DOM 快照（`recon/dom_raw/chat.html`）。
 * `ChatInteractive` 还原「更多工具」弹层与 composer 的占位/Enter 行为。
 *
 * **数据来源（等价实现）**：线上对话走模型服务、响应不可观测，也没有 LLM 可本地复刻，
 * 所以对话与消息落在复刻后端的 `chat_conversations` / `chat_messages` 里，
 * 助手回复由后端本地规则生成，并在内容里**明确标注**是复刻版的本地应答
 * （同时尽量给出该用哪个真实模型的建议）。`?c=<id>` 选中会话。
 */
export const dynamic = 'force-dynamic';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  const jar = (await cookies()).toString();
  const session = await resolveSession(jar);

  const list = await backendGet<{ conversations: any[] }>('/api/chat/conversations', jar);
  const conversations = list?.conversations ?? [];

  let active: any = null;
  let messages: any[] = [];
  if (c) {
    const detail = await backendGet<{ conversation: any; messages: any[] }>(`/api/chat/conversations/${c}`, jar);
    if (detail?.conversation) {
      active = detail.conversation;
      messages = detail.messages ?? [];
    }
  }

  return (
    <>
      <ChatContent
        userName={session.user?.name}
        userEmail={session.user?.email}
        conversations={conversations}
        active={active}
        messages={messages}
      />
      <ChatInteractive />
      <ChatSend activeId={active?.id ?? null} />
      <ChatControls activeId={active?.id ?? null} />
    </>
  );
}

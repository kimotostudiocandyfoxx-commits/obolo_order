'use client';

import dynamic from 'next/dynamic';

/** The chat as a stage (Dragon-Quest-battle-like composition, original moon look). Prototype with mock data. See design/spec/moon-core/CHAT-STAGE.md */
const ChatStageLab = dynamic(() => import('@/components/chatstage/ChatStageLab').then((m) => m.ChatStageLab), { ssr: false });

export default function ChatStagePage() {
  return <ChatStageLab />;
}

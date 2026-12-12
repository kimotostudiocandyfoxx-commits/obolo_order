'use client';

import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { CHAT_STYLE_CHANGED, CHAT_STYLE_DEFAULT, CHAT_STYLE_KEY, readChatStyle, saveChatStyle, type ChatStyle } from './chatStyle';

/**
 * the viewer's own 「チャットの演出」 (lib/talk/chatStyle): this device's copy at once, then the server's (GET /me/chat-style,
 * kept back on the device); follows a change made in settings or another tab
 */
export function useChatStyle(): ChatStyle {
  const [s, setS] = useState<ChatStyle>(CHAT_STYLE_DEFAULT);
  useEffect(() => {
    let live = true;
    const again = () => setS(readChatStyle());
    again();
    getApi()
      .chatStyleState()
      .then((v) => {
        if (live && v.style !== readChatStyle()) saveChatStyle(v.style);
      })
      .catch(() => undefined);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === CHAT_STYLE_KEY) again();
    };
    window.addEventListener(CHAT_STYLE_CHANGED, again);
    window.addEventListener('storage', onStorage);
    return () => {
      live = false;
      window.removeEventListener(CHAT_STYLE_CHANGED, again);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return s;
}

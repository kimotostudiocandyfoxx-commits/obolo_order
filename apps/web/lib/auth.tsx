'use client';

import { isCosmosAfter, type Me } from '@obolo/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, getApi, tokenStore } from './api';
import { setCosmosAfterHere } from './cosmosAfter';
import { setBati2Voice, setBatiVoiceEgg } from './story/lineVoice';

type Status = 'loading' | 'guest' | 'authed';

interface AuthValue {
  status: Status;
  me: Me | null;
  signIn: (token: string, me: Me) => void;
  signOut: () => Promise<void>;
  setMe: (me: Me) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!tokenStore.get()) {
      setStatus('guest');
      return;
    }
    // Only a rejected session logs out; a network hiccup while opening keeps the token (retried once).
    const load = (retry: boolean) =>
      getApi()
        .me()
        .then((u) => {
          setMe(u);
          setStatus('authed');
        })
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) {
            tokenStore.clear();
            setStatus('guest');
          } else if (retry) setTimeout(() => void load(false), 1500);
          else setStatus('guest');
        });
    void load(true);
  }, []);

  // M-R342: {bati}'s story lines play in its egg's voice (the {bati} in the chat now)
  const egg = me?.bati?.egg;
  useEffect(() => {
    setBatiVoiceEgg(egg ?? null);
  }, [egg]);
  // client 2026-12-11: {bati2}'s lines in the voice that fits its look
  const bati2Voice = me?.batis?.find((b) => b.half2)?.half2Voice;
  useEffect(() => {
    setBati2Voice(bati2Voice ?? null);
  }, [bati2Voice]);

  // 〔コスモス後〕 (client 2026-12-13): remembered on this browser, so the switches that live in the browser (Mars film mode)
  // turn on with it — lib/cosmosAfter.ts
  const cosmos = isCosmosAfter(me?.story);
  useEffect(() => {
    if (me) setCosmosAfterHere(cosmos);
  }, [me, cosmos]);

  const signIn = useCallback((token: string, u: Me) => {
    tokenStore.set(token);
    setMe(u);
    setStatus('authed');
  }, []);

  const signOut = useCallback(async () => {
    await getApi().logout();
    setMe(null);
    setStatus('guest');
  }, []);

  const value = useMemo(() => ({ status, me, signIn, signOut, setMe }), [status, me, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** the signed-in member when there is an AuthProvider above (the story's screens also play in previews without one) */
export function useMaybeMe(): Me | null {
  return useContext(AuthContext)?.me ?? null;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

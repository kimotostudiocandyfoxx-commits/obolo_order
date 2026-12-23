'use client';

import { ProfileSheet } from '@/components/enter/ProfileSheet';
import { logout } from '@/lib/core/authClient';
import { ROUTES } from '@/lib/core/newWorld';
import { loginUrl } from '@/lib/core/entry';
import { useState } from 'react';

/** /me: my profile in the new world (name, colour, figure) and ログアウト; ひろばへ goes to /enter. Same sheet as the plaza's プロフィール. */
export default function MePage() {
  const [busy, setBusy] = useState(false);
  return <ProfileSheet busy={busy} onClose={() => window.location.assign(ROUTES.enter)} onLogout={() => { setBusy(true); void logout().then(() => window.location.replace(loginUrl())); }} />;
}

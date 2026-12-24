'use client';

import { Suspense } from 'react';
import { LoginFlow } from '@/components/login/LoginFlow';

/** /lab/login and /login: returning members (e-mail + 6-digit code). The invite screen is /join/<code>; the whole flow lives in components/login/LoginFlow.tsx */
export default function Page() { return <Suspense fallback={null}><LoginFlow /></Suspense>; }

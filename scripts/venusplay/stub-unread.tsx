// harness only: esbuild cannot tell components/moonmark/UnreadMark.tsx from unreadMark.ts (same name, different case), so the unread mark is a no-op here
export const UnreadMark = (): null => null;

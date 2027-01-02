// QA build only: the unread mark is drawn nowhere in the Neptune lab; esbuild (offline harness) trips over the module's case-sensitive sibling, so the lab links this empty stand-in.
export function UnreadMark(): null { return null; }

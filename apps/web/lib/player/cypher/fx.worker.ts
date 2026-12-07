/// <reference lib="webworker" />
import { processTake, type TakeJob } from './fx';

/**
 * Saturn サイファーモード's effects off the main thread (client 2026-12-07: no stutter in the beat or the hopping while
 * a voice is made). One job in, the ready take back with its buffers transferred.
 */
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = (e: MessageEvent<{ id: number; job: TakeJob }>) => {
  const { id, job } = e.data;
  try {
    const r = processTake(job);
    post({ id, ok: true, r }, [r.L.buffer, r.R.buffer]);
  } catch (err) {
    post({ id, ok: false, error: String(err) });
  }
};

import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeArgs, encodeArgs, tightenPauses } from './audio';
import { textToSpeech } from './fish.client';

/**
 * Client 2026-11-30 (@obolo/shared voicePause.ts): every voice read through Fish is sent with its written pauses as
 * one 「、」 at most, and its long silences are cut — but a sung text is sent and kept as it is.
 */
describe('Fish: the words sent and the sound kept (client 2026-11-30)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = () => {
    const sent: { text: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: { body: string }) => {
        sent.push(JSON.parse(init.body) as { text: string });
        // not a real sound: tightenPauses leaves anything this small as it is (no ffmpeg in this test)
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      }),
    );
    return sent;
  };

  it('a spoken text: its written pauses become one 、 (the words on screen are the caller’s, unchanged)', async () => {
    const sent = stub();
    const mp3 = await textToSpeech('k', 's2.1-pro', { text: 'そう、、、か。……いいね', referenceId: 'r' });
    expect(sent[0].text).toBe('そう、か。いいね');
    expect([...mp3]).toEqual([1, 2, 3]);
  });

  it('a sung text is sent exactly as written', async () => {
    const sent = stub();
    await textToSpeech('k', 's2.1-pro', { text: '[singing] ら、、、ら……', referenceId: 'r' });
    expect(sent[0].text).toBe('[singing] ら、、、ら……');
  });
});

describe('tightenPauses: the ffmpeg arguments', () => {
  it('decodes to mono 16-bit PCM and encodes a constant bit rate MP3', () => {
    expect(decodeArgs('/x/in.mp3')).toEqual(expect.arrayContaining(['-i', '/x/in.mp3', '-ac', '1', '-f', 's16le', 'pipe:1']));
    expect(encodeArgs(64)).toEqual(expect.arrayContaining(['-f', 's16le', '-i', 'pipe:0', '-b:a', '64k', 'pipe:1']));
  });

  it('anything too small to be a sound comes back as it was (no ffmpeg run)', async () => {
    const tiny = Buffer.from([9, 9, 9]);
    expect(await tightenPauses(tiny)).toBe(tiny);
  });
});

// a real run only where ffmpeg answers, and only if it can make the test sound at all (CI's ffmpeg has refused
// lavfi graphs before with -22: then this is skipped, not failed)
const FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0;
function testMp3(): Buffer | null {
  // 0.5 s tone, 1.5 s silence, 0.5 s tone, 1 s silence — as an MP3 (128 kbit/s)
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', "aevalsrc='0.3*sin(2*PI*300*t)*(lt(t,0.5)+between(t,2,2.5))':s=44100:d=3.5", '-ac', '1', '-b:a', '128k', '-f', 'mp3', 'pipe:1'],
    { maxBuffer: 1 << 24 },
  );
  return r.status === 0 && r.stdout.length > 2000 ? r.stdout : null;
}
const seconds = (mp3: Buffer) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', '-i', 'pipe:0'], { input: mp3 }).stdout.toString().trim() || 0);

describe.skipIf(!FFMPEG)('tightenPauses run for real (ffmpeg on this machine)', () => {
  it('the long silences go: about 3.5 s of sound → about 1.3 s, never empty', async () => {
    const mp3 = testMp3();
    if (!mp3) return;
    const out = await tightenPauses(mp3, 128);
    expect(out.length).toBeGreaterThan(1000);
    expect(out.length).toBeLessThan(mp3.length);
    const s = seconds(out);
    // ffprobe may not time a piped MP3 on every machine: the size says it too (128 kbit/s = 16 kB a second)
    if (s > 0) {
      expect(s).toBeGreaterThan(1);
      expect(s).toBeLessThan(1.8);
    } else expect(out.length).toBeLessThan(1.8 * 16_000 + 2000);
  });
});

import type { MediaKind } from '@obolo/core-types';
import type { ProbeMeta } from './backend';

/**
 * The accepted file presets (CORE-DESIGN §4, DECISIONS #6). The core VALIDATES, it never converts: the app's export produces the preset.
 * First-proposal numbers taken from the old system's MEDIA_POLICY (flagged for the owner/engineering in M2-NOTES). A reject names the failing field.
 */
export const PRESET = {
  image: { mimes: ['image/webp', 'image/jpeg'], maxLongSide: 1600 },
  audio: { mimes: ['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/ogg'], maxBitrate: 160_000, maxSeconds: 30 * 60 },
  video: { mimes: ['video/mp4'], maxShortSide: 720, maxFps: 30, maxVideoBitrate: 1_500_000, maxAudioBitrate: 128_000, maxSeconds: 180, codecs: ['h264'], audioCodecs: ['aac'], pixFmt: 'yuv420p' },
  model: { mimes: ['model/gltf-binary'] },
} as const;

export type PresetResult = { ok: true } | { ok: false; field: string; reason: string };
const bad = (field: string, reason: string): PresetResult => ({ ok: false, field, reason });
const num = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function checkPreset(kind: MediaKind, m: ProbeMeta): PresetResult {
  switch (kind) {
    case 'image': {
      const p = PRESET.image;
      if (!(p.mimes as readonly string[]).includes(m.mime)) return bad('mime', `image must be ${p.mimes.join(' or ')}`);
      if (!num(m.width) || !num(m.height)) return bad('size', 'width and height unknown');
      if (Math.max(m.width, m.height) > p.maxLongSide) return bad('size', `longer side must be at most ${p.maxLongSide}px`);
      if (m.hasExif) return bad('exif', 'EXIF/GPS must be removed');
      return { ok: true };
    }
    case 'audio': {
      const p = PRESET.audio;
      if (!(p.mimes as readonly string[]).includes(m.mime)) return bad('mime', `audio must be ${p.mimes.join(' or ')}`);
      if (!num(m.seconds)) return bad('seconds', 'duration unknown');
      if (m.seconds > p.maxSeconds) return bad('seconds', `at most ${p.maxSeconds / 60} minutes`);
      if (num(m.audioBitrate) && m.audioBitrate > p.maxBitrate) return bad('audioBitrate', `at most ${p.maxBitrate / 1000} kbps`);
      return { ok: true };
    }
    case 'video': {
      const p = PRESET.video;
      if (!(p.mimes as readonly string[]).includes(m.mime)) return bad('mime', 'video must be mp4');
      if (!m.videoCodec || !(p.codecs as readonly string[]).includes(m.videoCodec)) return bad('videoCodec', 'H.264 only');
      if (m.audioCodec && !(p.audioCodecs as readonly string[]).includes(m.audioCodec)) return bad('audioCodec', 'AAC only');
      if (m.pixFmt && m.pixFmt !== p.pixFmt) return bad('pixFmt', 'yuv420p only');
      if (!num(m.width) || !num(m.height)) return bad('size', 'width and height unknown');
      if (Math.min(m.width, m.height) > p.maxShortSide) return bad('size', `shorter side must be at most ${p.maxShortSide}px`);
      if (num(m.fps) && m.fps > p.maxFps) return bad('fps', `at most ${p.maxFps} fps`);
      if (num(m.videoBitrate) && m.videoBitrate > p.maxVideoBitrate) return bad('videoBitrate', `at most ${p.maxVideoBitrate / 1_000_000} Mbps`);
      if (num(m.audioBitrate) && m.audioBitrate > p.maxAudioBitrate) return bad('audioBitrate', `at most ${p.maxAudioBitrate / 1000} kbps`);
      if (!num(m.seconds)) return bad('seconds', 'duration unknown');
      if (m.seconds > p.maxSeconds) return bad('seconds', `at most ${p.maxSeconds} seconds`);
      return { ok: true };
    }
    case 'model':
      return (PRESET.model.mimes as readonly string[]).includes(m.mime) ? { ok: true } : bad('mime', 'model must be a binary glTF (.glb)');
  }
}

export const EXT_OF_MIME: Readonly<Record<string, string>> = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'video/mp4': 'mp4', 'model/gltf-binary': 'glb',
};

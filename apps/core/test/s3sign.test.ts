import { describe, expect, it } from 'vitest';
import { presignUrl, signHeaders, sha256Hex } from '../src/media/s3sign';

/** the worked examples of the AWS Signature V4 documentation for S3 (the example keys are public documentation values, not secrets) */
const cred = { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1' };
const now = new Date('2013-05-24T00:00:00Z');

describe('SigV4 signer', () => {
  it('header form: GET Object with a Range (AWS doc example)', () => {
    const h = signHeaders({ ...cred, now, method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/test.txt', headers: { range: 'bytes=0-9' } });
    expect(h.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
    expect(h.host).toBeUndefined();
  });
  it('header form: PUT Object with a body (AWS doc example)', () => {
    const body = 'Welcome to Amazon S3.';
    const h = signHeaders({
      ...cred,
      now,
      method: 'PUT',
      url: 'https://examplebucket.s3.amazonaws.com/test%24file.text',
      headers: { date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' },
      payloadHash: sha256Hex(body),
    });
    expect(h.authorization).toContain('SignedHeaders=date;host;x-amz-content-sha256;x-amz-date;x-amz-storage-class');
    expect(h.authorization).toContain('Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd');
  });
  it('query form: presigned GET (AWS doc example)', () => {
    const url = presignUrl({ ...cred, now, method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/test.txt', expiresSeconds: 86400 });
    expect(new URL(url).searchParams.get('X-Amz-Signature')).toBe('aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404');
    expect(new URL(url).searchParams.get('X-Amz-SignedHeaders')).toBe('host');
  });
  it('the presigned expiry is clamped to 1 s .. 7 days', () => {
    const q = (n: number) => new URL(presignUrl({ ...cred, now, method: 'PUT', url: 'https://b.example/k', expiresSeconds: n })).searchParams.get('X-Amz-Expires');
    expect(q(0)).toBe('1');
    expect(q(10 ** 9)).toBe('604800');
  });
  it('a signed content-type is part of the signature', () => {
    const a = presignUrl({ ...cred, now, method: 'PUT', url: 'https://b.example/k', expiresSeconds: 60, signedHeaders: { 'content-type': 'image/webp' } });
    const b = presignUrl({ ...cred, now, method: 'PUT', url: 'https://b.example/k', expiresSeconds: 60, signedHeaders: { 'content-type': 'image/jpeg' } });
    expect(new URL(a).searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host');
    expect(new URL(a).searchParams.get('X-Amz-Signature')).not.toBe(new URL(b).searchParams.get('X-Amz-Signature'));
  });
});

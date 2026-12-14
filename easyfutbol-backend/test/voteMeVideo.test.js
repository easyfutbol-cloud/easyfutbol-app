import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFfmpegArgs, VIDEO_SECONDS } from '../src/services/voteMeVideoService.js';

const LAYERS = { bg: '/t/bg.png', headline: '/t/h.png', card: '/t/c.png', footer: '/t/f.png' };

test('builds a 1080x1920 H.264 video from the four layers, in order', () => {
  const args = buildFfmpegArgs(LAYERS, '/t/out.mp4');
  const inputs = args.filter((_, i) => args[i - 1] === '-i');
  assert.deepEqual(inputs.slice(0, 4), ['/t/bg.png', '/t/h.png', '/t/c.png', '/t/f.png']);
  assert.ok(inputs[4].startsWith('anullsrc'));
  assert.equal(args.at(-1), '/t/out.mp4');
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('+faststart'));
  assert.ok(args[args.indexOf('-filter_complex') + 1].includes(`fade=t=out:st=${VIDEO_SECONDS - 0.6}`));
});

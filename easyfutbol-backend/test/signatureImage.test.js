import test from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { SignatureImageError, processSignaturePhoto } from '../src/services/signatureImage.js';
import { stripPlusPrivate } from '../src/services/weeklyCardService.js';

// Folio gris claro (como una foto real) con un trazo oscuro en forma de onda.
function paper(width, height, { stroke = true, dark = false } = {}) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const wave = height / 2 + Math.sin(x / 18) * height * 0.18;
      const inStroke = stroke && x > width * 0.15 && x < width * 0.85 && Math.abs(y - wave) < 3;
      const v = dark ? 40 : inStroke ? 30 : 225 + ((x + y) % 7);
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

const asPng = (img) => { const png = new PNG({ width: img.width, height: img.height }); img.data.copy(png.data); return PNG.sync.write(png); };

test('signature photo → transparent PNG cropped to the stroke', () => {
  const { png, width, height } = processSignaturePhoto(asPng(paper(600, 300)), 'image/png');
  const out = PNG.sync.read(png);
  assert.equal(out.width, width);
  assert.ok(width < 600 && width > 400, `cropped width ${width}`);
  assert.ok(height < 200, `cropped height ${height}`);
  let opaque = 0; let clear = 0;
  for (let i = 3; i < out.data.length; i += 4) { if (out.data[i] > 200) opaque += 1; if (out.data[i] === 0) clear += 1; }
  assert.ok(opaque > 500, 'the stroke stays');
  assert.ok(clear > opaque, 'the paper becomes transparent');
});

test('signature photo works from a JPEG too', () => {
  const { data } = jpeg.encode(paper(500, 250), 90);
  assert.ok(processSignaturePhoto(data, 'image/jpeg').width > 300);
});

test('signature photo rejects blank, dark and unreadable images', () => {
  assert.throws(() => processSignaturePhoto(asPng(paper(400, 200, { stroke: false })), 'image/png'), SignatureImageError);
  assert.throws(() => processSignaturePhoto(asPng(paper(400, 200, { dark: true })), 'image/png'), SignatureImageError);
  assert.throws(() => processSignaturePhoto(Buffer.from('not an image'), 'image/jpeg'), SignatureImageError);
});

test('pending and rejected signatures are only for the owner', () => {
  const card = { overall: 80, plus: { since: '2026-10-14', signature_url: '/a.png', signature_pending: { url: '/b.png' }, signature_rejected: { reason: 'x' } } };
  assert.deepEqual(stripPlusPrivate(card).plus, { since: '2026-10-14', signature_url: '/a.png' });
  const plain = { overall: 80, plus: { since: '2026-10-14' } };
  assert.equal(stripPlusPrivate(plain), plain);
});

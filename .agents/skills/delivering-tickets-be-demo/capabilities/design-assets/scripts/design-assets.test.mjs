import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { movetoPoints, rankIcons, scoreIcon } from './match-icon.mjs';
import { decodePng } from './png.mjs';
import { hex, parseHex, sampleRegion } from './sample-px.mjs';

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const chunk = (type, body) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  return Buffer.concat([head, body, Buffer.alloc(4)]);
};

// Test encoder: row y uses filter y % 5, so every filter of the decoder is exercised.
function encodePng({ width, height, colour = 6, depth = 8, pixel, palette, interlace = 0 }) {
  const bpp = (CHANNELS[colour] * depth) / 8;
  const stride = width * bpp;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(stride);
    for (let x = 0; x < width; x++) {
      const values = pixel(x, y);
      values.forEach((value, channel) => {
        if (depth === 16) row.writeUInt16BE(value * 257, x * bpp + channel * 2);
        else row[x * bpp + channel] = value;
      });
    }
    rows.push(row);
  }
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  const raw = [];
  rows.forEach((row, y) => {
    const filter = y % 5;
    const out = Buffer.alloc(stride + 1);
    out[0] = filter;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? row[x - bpp] : 0;
      const up = y > 0 ? rows[y - 1][x] : 0;
      const upLeft = y > 0 && x >= bpp ? rows[y - 1][x - bpp] : 0;
      out[x + 1] = (row[x] - [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter]) & 0xff;
    }
    raw.push(out);
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = depth;
  header[9] = colour;
  header[12] = interlace;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    ...(palette ? [chunk('PLTE', Buffer.from(palette.flat()))] : []),
    chunk('IDAT', deflateSync(Buffer.concat(raw))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 6x6 white image with a 2x2 block of #292929 at 50 % opacity at (2,2).
const mockup = () => encodePng({ width: 6, height: 6, pixel: (x, y) => (x >= 2 && x < 4 && y >= 2 && y < 4 ? [41, 41, 41, 128] : [255, 255, 255, 255]) });

test('decodePng handles every filter, colour type and 16-bit depth', () => {
  const image = decodePng(mockup());
  assert.deepEqual([image.width, image.height], [6, 6]);
  assert.deepEqual(image.pixel(2, 2), [148, 148, 148]);
  assert.deepEqual(image.pixel(0, 5), [255, 255, 255]);
  const gradient = (x, y) => [x * 40, y * 40, (x + y) * 10];
  const rgb = decodePng(encodePng({ width: 6, height: 6, colour: 2, pixel: gradient }));
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) assert.deepEqual(rgb.pixel(x, y), gradient(x, y));
  assert.deepEqual(decodePng(encodePng({ width: 2, height: 2, colour: 0, pixel: () => [7] })).pixel(1, 1), [7, 7, 7]);
  assert.deepEqual(decodePng(encodePng({ width: 2, height: 2, colour: 4, pixel: () => [0, 0] })).pixel(0, 0), [255, 255, 255]);
  assert.deepEqual(decodePng(encodePng({ width: 2, height: 1, colour: 3, palette: [[1, 2, 3], [9, 8, 7]], pixel: x => [x] })).pixel(1, 0), [9, 8, 7]);
  assert.deepEqual(decodePng(encodePng({ width: 2, height: 2, colour: 6, depth: 16, pixel: () => [10, 20, 30, 255] })).pixel(1, 1), [10, 20, 30]);
  assert.throws(() => decodePng(Buffer.from('nope')), /not a PNG/);
  assert.throws(() => decodePng(encodePng({ width: 1, height: 1, colour: 2, pixel: () => [0, 0, 0], interlace: 1 })), /interlaced/);
});

test('sampleRegion finds ink, background and implied opacity', () => {
  const image = decodePng(mockup());
  assert.deepEqual(sampleRegion(image, [1, 1, 4, 4], parseHex('#292929')), { ink: '#949494', background: '#ffffff', opacity: 0.5 });
  assert.deepEqual(sampleRegion(image, [0, 0, 2, 2]), { ink: '#ffffff', background: '#ffffff' });
  assert.throws(() => sampleRegion(image, [5, 5, 3, 3]), /outside the 6x6 image/);
  assert.throws(() => sampleRegion(image, [0, 0, 0, 1]), /whole numbers/);
  assert.equal(hex([1, 171, 255]), '#01abff');
  assert.equal(parseHex('zzz'), null);
});

test('match-icon ranks icons by shared moveto points across viewBox sizes', () => {
  const design = '<svg viewBox="0 0 48 48"><path d="M24 4 L30 30"/><path d="M8 8 l1 1"/></svg>';
  assert.deepEqual(movetoPoints(design), [[0.5, 1 / 12], [1 / 6, 1 / 6]]);
  assert.deepEqual(movetoPoints('<svg width="10" height="10"><path d="M5,5"/></svg>'), [[0.5, 0.5]]);
  assert.deepEqual(scoreIcon([[0.5, 0.5]], [[0.5, 0.5], [0, 0]]), { hits: 1, extra: 1 });
  const project = makeProject({
    git: false,
    files: {
      'icons/rotate.svg': '<svg viewBox="0 0 24 24"><path d="M12 2 L1 1"/><path d="M4 4"/></svg>',
      'icons/sub/half.svg': '<svg viewBox="0 0 24 24"><path d="M12 2"/><path d="M20 20"/><path d="M1 1"/></svg>',
      'icons/other.svg': '<svg viewBox="0 0 24 24"><path d="M3 3"/></svg>',
      'design.svg': design,
      'empty.svg': '<svg viewBox="0 0 24 24"><path d="m1 1"/></svg>',
      'mockup.png': mockup(),
    },
  });
  try {
    const { points, ranked } = rankIcons({ design, dir: `${project.root}/icons` });
    assert.equal(points, 2);
    assert.deepEqual(ranked, [{ file: 'rotate.svg', hits: 2, extra: 0 }, { file: 'sub/half.svg', hits: 1, extra: 2 }]);
    let result = runScript(project, '../capabilities/design-assets/scripts/match-icon.mjs', ['design.svg', '--dir', 'icons', '--top', '1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^rotate\.svg: 2\/2 match, 0 extra$/m);
    assert.doesNotMatch(result.out, /half/);
    assert.equal(runScript(project, '../capabilities/design-assets/scripts/match-icon.mjs', ['empty.svg', '--dir', 'icons']).code, 2);
    assert.equal(runScript(project, '../capabilities/design-assets/scripts/match-icon.mjs', ['design.svg']).code, 2);

    result = runScript(project, '../capabilities/design-assets/scripts/sample-px.mjs', ['mockup.png', '1,1,4,4', '--ink', '#292929']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^mockup\.png: 6x6$/m);
    assert.match(result.out, /^1,1,4,4: ink #949494 · bg #ffffff · opacity of #292929 ≈ 0\.5$/m);
    assert.equal(runScript(project, '../capabilities/design-assets/scripts/sample-px.mjs', ['mockup.png', '9,9,1,1']).code, 2);
    assert.equal(runScript(project, '../capabilities/design-assets/scripts/sample-px.mjs', ['mockup.png', '1,1,1,1', '--ink', 'red']).code, 2);
  } finally {
    project.cleanup();
  }
});

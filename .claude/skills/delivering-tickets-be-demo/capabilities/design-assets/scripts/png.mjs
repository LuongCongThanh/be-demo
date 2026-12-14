// Minimal PNG decoder (no dependencies): non-interlaced, bit depth 8 or 16, grey / RGB / palette / grey+alpha / RGBA.
// Returns RGB pixels composited over white, which is how a mockup is seen.
import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
};

export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let offset = 8;
  let header;
  let palette;
  let transparency;
  const data = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') transparency = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (!header) throw new Error('PNG without IHDR');
  const { width, height, depth, colour, interlace } = header;
  if (interlace) throw new Error('interlaced PNG is not supported; re-export without interlacing');
  if (![8, 16].includes(depth) || !(colour in CHANNELS)) throw new Error(`PNG bit depth ${depth} / colour type ${colour} is not supported`);
  const bytesPerPixel = (CHANNELS[colour] * depth) / 8;
  const stride = width * bytesPerPixel;
  const raw = inflateSync(Buffer.concat(data));
  const pixels = Buffer.alloc(width * height * bytesPerPixel);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= bytesPerPixel ? pixels[y * stride + x - bytesPerPixel] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? pixels[(y - 1) * stride + x - bytesPerPixel] : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      if (predictor === undefined) throw new Error(`bad PNG filter ${filter}`);
      pixels[y * stride + x] = (line[x] + predictor) & 0xff;
    }
  }
  const sample = (index, channel) => (depth === 16 ? pixels[index * 2 * CHANNELS[colour] + channel * 2] : pixels[index * CHANNELS[colour] + channel]);
  const rgb = new Uint8Array(width * height * 3);
  for (let index = 0; index < width * height; index++) {
    let r;
    let g;
    let b;
    let alpha = 255;
    if (colour === 3) {
      const entry = sample(index, 0);
      [r, g, b] = [palette[entry * 3], palette[entry * 3 + 1], palette[entry * 3 + 2]];
      if (transparency && entry < transparency.length) alpha = transparency[entry];
    } else if (colour === 0 || colour === 4) {
      r = g = b = sample(index, 0);
      if (colour === 4) alpha = sample(index, 1);
    } else {
      [r, g, b] = [sample(index, 0), sample(index, 1), sample(index, 2)];
      if (colour === 6) alpha = sample(index, 3);
    }
    const over = value => Math.round((value * alpha + 255 * (255 - alpha)) / 255);
    rgb.set([over(r), over(g), over(b)], index * 3);
  }
  return { width, height, pixel: (x, y) => [...rgb.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)] };
}

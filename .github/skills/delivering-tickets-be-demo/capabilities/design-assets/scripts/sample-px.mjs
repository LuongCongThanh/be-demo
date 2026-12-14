// Reads colours off a mockup PNG without opening the image: the darkest (ink) and lightest (background) pixel of each
// region, and, with --ink, the opacity the region implies for that ink on that background (design tools often export
// a faded label as the base colour at reduced opacity).
//   node <skill>/capabilities/design-assets/scripts/sample-px.mjs <png> <x,y,w,h> [<x,y,w,h> ...] [--ink #292929]
import { readFileSync } from 'node:fs';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';
import { decodePng } from './png.mjs';

export const hex = rgb => `#${rgb.map(value => value.toString(16).padStart(2, '0')).join('')}`;
export const parseHex = text => (/^#?[0-9a-f]{6}$/i.test(text ?? '') ? [0, 2, 4].map(index => Number.parseInt(text.replace('#', '').slice(index, index + 2), 16)) : null);

export function sampleRegion(image, [x0, y0, w, h], ink) {
  if ([x0, y0, w, h].some(value => !Number.isInteger(value) || value < 0) || w === 0 || h === 0) throw new Error('region must be x,y,w,h with whole numbers, w and h > 0');
  if (x0 + w > image.width || y0 + h > image.height) throw new Error(`region ${x0},${y0},${w},${h} is outside the ${image.width}x${image.height} image`);
  let darkest = null;
  let lightest = null;
  for (let x = x0; x < x0 + w; x++) {
    for (let y = y0; y < y0 + h; y++) {
      const pixel = image.pixel(x, y);
      const sum = pixel[0] + pixel[1] + pixel[2];
      if (!darkest || sum < darkest.sum) darkest = { pixel, sum };
      if (!lightest || sum > lightest.sum) lightest = { pixel, sum };
    }
  }
  const result = { ink: hex(darkest.pixel), background: hex(lightest.pixel) };
  if (ink) {
    const channel = [0, 1, 2].reduce((best, index) => (Math.abs(lightest.pixel[index] - ink[index]) > Math.abs(lightest.pixel[best] - ink[best]) ? index : best), 0);
    const span = lightest.pixel[channel] - ink[channel];
    if (span !== 0) result.opacity = Number(((lightest.pixel[channel] - darkest.pixel[channel]) / span).toFixed(2));
  }
  return result;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const [file, ...regions] = args._;
  if (!file || regions.length === 0) fail('Usage: sample-px.mjs <png> <x,y,w,h> [...] [--ink #rrggbb]');
  const ink = args.ink ? parseHex(args.ink) : null;
  if (args.ink && !ink) fail('--ink must be #rrggbb');
  try {
    const image = decodePng(readFileSync(file));
    console.log(`${file}: ${image.width}x${image.height}`);
    for (const region of regions) {
      const result = sampleRegion(image, region.split(',').map(Number), ink);
      console.log(`${region}: ink ${result.ink} · bg ${result.background}${result.opacity === undefined ? '' : ` · opacity of ${args.ink} ≈ ${result.opacity}`}`);
    }
  } catch (error) {
    fail(error.message);
  }
}

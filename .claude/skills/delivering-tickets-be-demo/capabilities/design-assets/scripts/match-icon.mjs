// Ranks the SVG icons of a folder by how many absolute moveto points they share with a design icon. Icon names
// mislead ("refresh" may be a dashed circle), geometry does not.
//   node <skill>/capabilities/design-assets/scripts/match-icon.mjs <design.svg> [--dir <icon svg folder>] [--top 5]
// Folder: --dir, else capabilities.design-assets.iconDir (e.g. node_modules/<icon set>/svg or the project's icons folder).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, posix } from '../../../scripts/lib/config.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';

const TOLERANCE = 0.003;

// Points normalised to the icon's own viewBox (0..1), so a 20-unit design icon and a 24-unit library icon compare.
export function movetoPoints(svg) {
  const box = /viewBox="\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  const [minX, minY, width, height] = box ? box.slice(1).map(Number) : [0, 0, Number(/width="([\d.]+)/.exec(svg)?.[1] ?? 24), Number(/height="([\d.]+)/.exec(svg)?.[1] ?? 24)];
  const points = [];
  for (const [, d] of svg.matchAll(/\sd="([^"]+)"/g)) {
    for (const [, x, y] of d.matchAll(/M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)) points.push([(Number(x) - minX) / width, (Number(y) - minY) / height]);
  }
  return points;
}

export function scoreIcon(target, candidate) {
  const hits = target.filter(([x, y]) => candidate.some(([cx, cy]) => Math.abs(cx - x) < TOLERANCE && Math.abs(cy - y) < TOLERANCE)).length;
  return { hits, extra: candidate.length - hits };
}

function* svgFiles(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* svgFiles(full);
    else if (name.endsWith('.svg')) yield full;
  }
}

export function rankIcons({ design, dir, top = 5 }) {
  const target = movetoPoints(design);
  if (target.length === 0) throw new Error('the design SVG has no absolute moveto (M x y) in any path');
  const ranked = [];
  for (const file of svgFiles(dir)) {
    const { hits, extra } = scoreIcon(target, movetoPoints(readFileSync(file, 'utf8')));
    if (hits > 0) ranked.push({ file: posix(path.relative(dir, file)), hits, extra });
  }
  ranked.sort((a, b) => b.hits - a.hits || a.extra - b.extra || a.file.localeCompare(b.file));
  return { points: target.length, ranked: ranked.slice(0, top) };
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const [file] = args._;
  if (!file) fail('Usage: match-icon.mjs <design.svg> [--dir <folder>] [--top 5]');
  const dir = args.dir ?? loadConfig().config.capabilities?.['design-assets']?.iconDir;
  if (!dir || !existsSync(dir)) fail(`icon folder not found: ${dir ?? '(set --dir or capabilities.design-assets.iconDir)'}`);
  try {
    const { points, ranked } = rankIcons({ design: readFileSync(file, 'utf8'), dir, top: Number(args.top ?? 5) });
    console.log(`design moveto points: ${points}`);
    for (const item of ranked) console.log(`${item.file}: ${item.hits}/${points} match, ${item.extra} extra`);
    if (ranked.length === 0) console.log('NO MATCH: add the design icon to the project as its own SVG component');
  } catch (error) {
    fail(error.message);
  }
}

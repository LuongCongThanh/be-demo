// Text-quality rules for ticket docs: no template placeholder left, no empty section.

// why: `<n>`, `<yyyy-mm-dd>`, `<KEY>` left from the template read as finished data to a reviewer.
const PLACEHOLDER = /<(?!br\s*\/?>|!--|\/|https?:)[A-Za-z][^<>\n|]{0,60}>/g;

export function placeholders(markdown) {
  const found = [];
  let inFence = false;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const withoutCode = line.replace(/`[^`]*`/g, '');
    for (const [match] of withoutCode.matchAll(PLACEHOLDER)) found.push({ line: index + 1, text: match });
  }
  return found;
}

export function emptySections(markdown) {
  const lines = markdown.split(/\r?\n/);
  const empty = [];
  for (let index = 0; index < lines.length; index++) {
    const heading = /^(#{2,3}) (.+)$/.exec(lines[index]);
    if (!heading) continue;
    let content = false;
    for (let next = index + 1; next < lines.length; next++) {
      const deeper = /^(#{2,3}) /.exec(lines[next]);
      if (deeper && deeper[1].length <= heading[1].length) break;
      if (deeper) {
        content = true;
        break;
      }
      if (lines[next].trim()) {
        content = true;
        break;
      }
    }
    if (!content) empty.push(heading[2]);
  }
  return empty;
}

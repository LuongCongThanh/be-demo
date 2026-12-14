// Reads the numbered sections and tables of the ticket docs (spec, plan, report).

export function section(markdown, number) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(line => new RegExp(`^## ${number}\\.(\\s|$)`).test(line));
  if (start === -1) return '';
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index++) {
    if (/^## \d+\./.test(lines[index])) {
      end = index;
      break;
    }
  }
  return lines.slice(start + 1, end).join('\n');
}

export const hasSection = (markdown, number) => new RegExp(`^## ${number}\\.(\\s|$)`, 'm').test(markdown);

// why: a cell may hold an escaped pipe (`a \| b`); splitting on every `|` would shift the columns after it.
export function splitRow(line) {
  const cells = [];
  let current = '';
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '\\' && line[index + 1] === '|') {
      current += '\\|';
      index++;
    } else if (char === '|') {
      cells.push(current);
      current = '';
    } else current += char;
  }
  cells.push(current);
  return cells.slice(1, -1).map(cell => cell.trim());
}

export const tableRows = markdown => markdown
  .split(/\r?\n/)
  .filter(line => line.trim().startsWith('|') && !/^\|\s*:?-{3,}/.test(line.trim()))
  .map(line => splitRow(line.trim()));

// First table of the text, as objects keyed by header name.
export function firstTable(markdown) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(line => line.trim().startsWith('|'));
  if (start === -1) return [];
  const block = [];
  for (let index = start; index < lines.length && lines[index].trim().startsWith('|'); index++) block.push(lines[index]);
  const [header, ...rows] = tableRows(block.join('\n'));
  if (!header) return [];
  return rows.map(row => Object.fromEntries(header.map((name, index) => [name, row[index] ?? ''])));
}

export const column = (row, pattern) => Object.entries(row).find(([name]) => pattern.test(name))?.[1] ?? '';

export const isFilled = value => Boolean(value) && !/^\s*[—–-]?\s*$/.test(value);

export const backticked = text => [...text.matchAll(/`([^`]+)`/g)].map(match => match[1]);

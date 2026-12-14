// Small argv parser shared by every script: `--name value`, repeated flags, and boolean flags.
export function parseArgs(argv, { booleans = [], repeated = [] } = {}) {
  const result = { _: [] };
  for (const name of repeated) result[name] = [];
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      result._.push(token);
      continue;
    }
    const name = token.slice(2);
    if (booleans.includes(name)) {
      result[name] = true;
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
    index++;
    if (repeated.includes(name)) result[name].push(value);
    else result[name] = value;
  }
  return result;
}

export const splitList = value => (value ? value.split(',').map(item => item.trim()).filter(Boolean) : []);

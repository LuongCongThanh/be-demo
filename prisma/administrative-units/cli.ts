import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'prettier';
import {
  DATA_MIGRATION_NAME,
  administrativeUnitsSql,
  fromUpstream,
  readAdministrativeUnits,
  type AdministrativeUnits,
  type UpstreamProvince,
} from './administrative-units-sql.js';

const USAGE = `Usage:
  npx tsx prisma/administrative-units/cli.ts import <upstream.json> <version> <commit> <YYYY-MM-DD>
  npx tsx prisma/administrative-units/cli.ts migration <YYYYMMDDHHMMSS>_administrative_units_data_<version>`;

const [command, ...args] = process.argv.slice(2);

if (command === 'import' && args.length === 4) {
  const [file, version, commit, retrievedAt] = args;
  const data: AdministrativeUnits = {
    source: 'https://github.com/ThangLeQuoc/vietnamese-provinces-database',
    version,
    commit,
    retrievedAt,
    provinces: fromUpstream(JSON.parse(readFileSync(file, 'utf8')) as UpstreamProvince[]),
  };
  const path = 'prisma/administrative-units/administrative-units.json';
  writeFileSync(path, await format(JSON.stringify(data), { parser: 'json', printWidth: 150 }));
  console.log(`Wrote ${path}: ${data.provinces.length} provinces, ${data.provinces.flatMap(({ wards }) => wards).length} wards.`);
} else if (command === 'migration' && args.length === 1 && DATA_MIGRATION_NAME.test(args[0])) {
  const folder = join('prisma/migrations', args[0]);
  // Không `recursive`: thư mục đã có là migration đã tạo, không ghi đè.
  mkdirSync(folder);
  writeFileSync(join(folder, 'migration.sql'), administrativeUnitsSql(readAdministrativeUnits()));
  console.log(`Wrote ${folder}/migration.sql`);
} else {
  console.error(USAGE);
  process.exitCode = 2;
}

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DATA_FILE = 'prisma/administrative-units/administrative-units.json';
const MIGRATIONS = 'prisma/migrations';
/** Tên mọi migration nạp danh mục: `<timestamp>_administrative_units_data[_<phiên bản>]`. */
export const DATA_MIGRATION_NAME = /^\d{14}_administrative_units_data(_\w+)?$/;

interface Unit {
  code: string;
  name: string;
}

export interface ProvinceUnits extends Unit {
  wards: Unit[];
}

export interface AdministrativeUnits {
  source: string;
  version: string;
  commit: string;
  retrievedAt: string;
  provinces: ProvinceUnits[];
}

/** Phần dùng tới của `json/full_json_generated_data_vn_units.json` ở nguồn. */
interface UpstreamUnit {
  Code: string;
  FullName: string;
}

export type UpstreamProvince = UpstreamUnit & { Wards: UpstreamUnit[] };

export function readAdministrativeUnits(): AdministrativeUnits {
  return JSON.parse(readFileSync(DATA_FILE, 'utf8')) as AdministrativeUnits;
}

/** File SQL của migration nạp danh mục mới nhất. */
export function latestDataMigration(): string {
  const latest = readdirSync(MIGRATIONS)
    .filter((name) => DATA_MIGRATION_NAME.test(name))
    .sort()
    .at(-1);
  if (!latest) throw new Error(`No administrative units data migration in ${MIGRATIONS}`);
  return join(MIGRATIONS, latest, 'migration.sql');
}

export function fromUpstream(provinces: UpstreamProvince[]): ProvinceUnits[] {
  return provinces.map((province) => ({ ...toUnit(province), wards: province.Wards.map(toUnit).sort(byCode) })).sort(byCode);
}

/**
 * Upsert theo `code` rồi tắt đơn vị không còn trong danh mục (không xoá: địa chỉ và đơn cũ vẫn giữ mã). Chạy lại không
 * đổi dòng nào đã đúng.
 */
export function administrativeUnitsSql({ source, version, commit, retrievedAt, provinces }: AdministrativeUnits): string {
  const wards = provinces.flatMap((province) => province.wards.map((ward) => ({ ...ward, provinceCode: province.code })));
  return `-- Generated from ${DATA_FILE} by prisma/administrative-units/cli.ts; do not edit by hand.
-- Source: ${source} ${version} (${commit}), retrieved ${retrievedAt}.

INSERT INTO "provinces" ("code", "name", "is_active", "updated_at")
SELECT unit.code, unit.name, true, now() FROM (VALUES
${rows(provinces.map(({ code, name }) => [code, name]))}
) AS unit (code, name)
ON CONFLICT ("code") DO UPDATE SET "name" = EXCLUDED."name", "is_active" = true, "updated_at" = now()
WHERE ("provinces"."name", "provinces"."is_active") IS DISTINCT FROM (EXCLUDED."name", true);

INSERT INTO "wards" ("code", "province_code", "name", "is_active", "updated_at")
SELECT unit.code, unit.province_code, unit.name, true, now() FROM (VALUES
${rows(wards.map(({ code, provinceCode, name }) => [code, provinceCode, name]))}
) AS unit (code, province_code, name)
ON CONFLICT ("code") DO UPDATE SET "province_code" = EXCLUDED."province_code", "name" = EXCLUDED."name", "is_active" = true, "updated_at" = now()
WHERE ("wards"."province_code", "wards"."name", "wards"."is_active") IS DISTINCT FROM (EXCLUDED."province_code", EXCLUDED."name", true);

UPDATE "wards" SET "is_active" = false, "updated_at" = now()
WHERE "is_active" AND "code" NOT IN (${wards.map(({ code }) => literal(code)).join(', ')});

UPDATE "provinces" SET "is_active" = false, "updated_at" = now()
WHERE "is_active" AND "code" NOT IN (${provinces.map(({ code }) => literal(code)).join(', ')});
`;
}

function toUnit({ Code, FullName }: UpstreamUnit): Unit {
  const name = FullName.normalize('NFC').trim();
  return { code: Code, name: name.charAt(0).toLocaleUpperCase('vi') + name.slice(1) };
}

function byCode(left: Unit, right: Unit): number {
  return Number(left.code) - Number(right.code);
}

function rows(values: string[][]): string {
  return values.map((row) => `  (${row.map(literal).join(', ')})`).join(',\n');
}

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

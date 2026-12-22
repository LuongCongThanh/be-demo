import type { AuditJson } from '#src/infrastructure/audit/audit-log.port.js';

export type AuditObject = { [key: string]: AuditJson | null };

/** Đổi giá trị của bản ghi sang JSON lưu được ở `audit_logs.before/after`: Date → ISO, bigint → số (hoặc chuỗi khi vượt số nguyên an toàn). */
export function toAuditValue(value: unknown): AuditJson | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  if (Array.isArray(value)) return value.map((item) => toAuditValue(item)) as AuditJson[];
  if (typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    return Object.fromEntries(entries.map(([key, item]) => [key, toAuditValue(item)]));
  }
  return value as AuditJson;
}

/** Ảnh chụp các trường đã chọn của một bản ghi: `after` khi tạo, `before` khi xoá. */
export function auditSnapshot<T extends object>(record: T, fields: readonly (keyof T & string)[]): AuditObject {
  return Object.fromEntries(fields.map((field) => [field, toAuditValue(record[field])]));
}

/** Chỉ các trường có giá trị đổi, ở cả hai phía (ticket 89: `before`/`after` chỉ gồm trường đổi). */
export function auditChanges<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): { before: AuditObject; after: AuditObject } {
  const changes = { before: {} as AuditObject, after: {} as AuditObject };
  for (const field of fields) {
    const previous = toAuditValue(before[field]);
    const next = toAuditValue(after[field]);
    if (JSON.stringify(previous) === JSON.stringify(next)) continue;
    changes.before[field] = previous;
    changes.after[field] = next;
  }
  return changes;
}

/** Một dòng `audit_logs` như Admin đọc (Ticket 89 AC10). */
export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  requestId: string | null;
  createdAt: Date;
}

/** Lọc audit log: mọi điều kiện là AND; `from` tính cả, `to` không tính (như `GET /admin/orders`). */
export interface AuditLogFilter {
  page: number;
  limit: number;
  actorUserId?: string;
  entityType?: string;
  entityId?: string;
  from?: Date;
  to?: Date;
}

/** Loại lượt xem dữ liệu cá nhân (CMP-07), như enum `DataAccessAction` của Prisma. */
export const DATA_ACCESS_ACTIONS = ['VIEW_CUSTOMER', 'VIEW_ORDER', 'SEARCH_BY_PHONE'] as const;
export type DataAccessAction = (typeof DATA_ACCESS_ACTIONS)[number];

/** Một dòng `data_access_logs` như Admin đọc (Ticket 116 AC05). Không có `query_hmac`, `ip_hmac` (Q8). */
export interface DataAccessLogRecord {
  id: string;
  staffUserId: string;
  action: DataAccessAction;
  subjectUserId: string | null;
  orderId: string | null;
  createdAt: Date;
}

/** Lọc lịch sử truy cập: mọi điều kiện là AND; `from` tính cả, `to` không tính (như `GET /admin/audit-logs`). */
export interface DataAccessLogFilter {
  page: number;
  limit: number;
  staffUserId?: string;
  action?: DataAccessAction;
  subjectUserId?: string;
  orderId?: string;
  from?: Date;
  to?: Date;
}

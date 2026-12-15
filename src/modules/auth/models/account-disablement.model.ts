/** Lần khoá gần nhất của một Tài khoản, như back-office hiển thị (Ticket 101). */
export interface AccountDisablementView {
  reason: string | null;
  disabledAt: Date;
  disabledBy: { id: string; email: string };
}

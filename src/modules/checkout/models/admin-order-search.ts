/**
 * `q` của danh sách đơn back-office là tìm theo số điện thoại khi, sau trim, chỉ có chữ số, `+`, khoảng trắng hoặc
 * `-` và có ít nhất một chữ số (Ticket 116 Q4, như `classifySearch` của `user-profile`). Mã đơn luôn có chữ cái
 * (BR-ORD-03) nên không bị tính là SĐT. Trả SĐT đã trim, hoặc `null` khi không phải tìm theo SĐT.
 */
export function phoneQueryOf(q: string | undefined): string | null {
  const term = q?.trim() ?? '';
  return /^[\d+\s-]+$/.test(term) && /\d/.test(term) ? term : null;
}

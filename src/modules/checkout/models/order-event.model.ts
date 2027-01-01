/**
 * Sự kiện outbox khi một đơn bị huỷ (04-data-flows §10). Hiện chỉ T14 phát, để worker huỷ Vận đơn ở GHN: T7, T9 chưa có Vận
 * đơn nào ở GHN. Ticket 35 phát thêm cho T7, T9 cùng consumer email.
 */
export const ORDER_CANCELLED_EVENT = 'ordering.order-cancelled';

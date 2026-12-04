# Task 29: các phần triển khai

Chốt ngày 2026-11-29 khi làm lại PR #129 theo [ADR 0015](../../../../../../canonical/adr/0015-one-layered-architecture-for-every-module.md): `checkout` điều phối thanh toán online, chỉ có chiều `checkout → payment` ([payments.md §1](../../../../../../canonical/architecture/modules/payments.md#1-trách-nhiệm)). Ba PR làm tuần tự, mỗi PR review và merge khi CI xanh.

| #   | Phần                                                                               | Trạng thái  | PR  |
| --- | ---------------------------------------------------------------------------------- | ----------- | --- |
| 01  | [Module payment và adapter VNPay/MoMo](./01-payment-module-gateways.md)            | in-progress |     |
| 02  | [Đặt đơn online, Giữ hàng và xác nhận qua IPN](./02-online-checkout-settlement.md) | todo        |     |
| 03  | [Đối soát và hết hạn đơn chờ thanh toán](./03-reconciliation-expiry.md)            | todo        |     |

Năm bug review tìm thấy ở #129 được sửa trong phần tương ứng: VNPay querydr sai định dạng (01), MoMo kiểm `accessKey` trong IPN (01), MoMo không có hạn link (01), bán vượt tồn khi đặt đơn online (02), Đối soát lỗi khi serialize `bigint` (03).

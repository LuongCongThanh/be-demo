/**
 * Port đọc giờ hiện tại cho code nghiệp vụ (ADR 0016). `services/` nhận `Clock` qua DI thay vì gọi
 * `new Date()` hay `Date.now()`; `models/` nhận `now` làm tham số. Test dùng `FakeClock`.
 */
export abstract class Clock {
  abstract now(): Date;
}

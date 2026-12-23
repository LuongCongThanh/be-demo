import { Clock } from '#src/infrastructure/clock/clock.port.js';

/** `Clock` cho test: đứng yên ở giờ được đặt (mặc định lúc tạo) cho tới khi `set` hoặc `advance`. */
export class FakeClock extends Clock {
  private current: number;

  constructor(start: Date = new Date()) {
    super();
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  set(at: Date): void {
    this.current = at.getTime();
  }

  advance(ms: number): void {
    this.current += ms;
  }
}

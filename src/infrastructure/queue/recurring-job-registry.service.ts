import { Injectable } from '@nestjs/common';
import { RecurringJobs, type RecurringJob } from '#src/infrastructure/queue/recurring-job.port.js';

/** `RecurringJobs` trong bộ nhớ của tiến trình worker, theo thứ tự đăng ký. */
@Injectable()
export class RecurringJobRegistry extends RecurringJobs {
  private readonly jobs = new Map<string, RecurringJob>();

  register(job: RecurringJob): void {
    if (this.jobs.has(job.name)) throw new Error(`Recurring job ${job.name} is already registered`);
    this.jobs.set(job.name, job);
  }

  list(): readonly RecurringJob[] {
    return [...this.jobs.values()];
  }
}

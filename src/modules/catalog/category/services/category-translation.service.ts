import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Clock } from '#src/infrastructure/clock/clock.port.js';
import { CategoryTranslationJobRepository } from '#src/modules/catalog/category/services/contracts/category-translation-job.repository.js';
import { CategoryTranslator } from '#src/modules/catalog/category/services/contracts/category-translator.port.js';

const LEASE_MS = 60_000;
const BATCH_SIZE = 10;

/** Each translation row is the durable queue; failed work awaits explicit retry. */
@Injectable()
export class CategoryTranslationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CategoryTranslationService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly worker: CategoryTranslationJobRepository,
    private readonly translator: CategoryTranslator,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    if (!this.translator.enabled) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, 5_000);
    this.timer.unref();
    void this.tick();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  async tick(): Promise<void> {
    if (this.running || this.stopping || !this.translator.enabled) return;
    this.running = this.processBatch().catch(() => {
      this.logger.error('Category translation batch failed; pending work will be retried');
    });
    try {
      await this.running;
    } finally {
      this.running = undefined;
    }
  }

  private async processBatch(): Promise<void> {
    const at = this.clock.now();
    const enabledLanguages = await this.worker.findEnabledLocales();
    const enabled = new Map(enabledLanguages.map((language) => [language.locale, language.generation]));
    if (!enabled.size) return;
    const pending = await this.worker.findPendingTranslations([...enabled.keys()], at, BATCH_SIZE);
    for (const category of pending) {
      if (this.stopping) break;
      const generation = enabled.get(category.locale);
      if (generation === undefined || category.enableGeneration !== generation) continue;
      // A fresh lease per claim, not per batch (HTTP may take ten seconds each).
      const now = this.clock.now();
      const lease = new Date(now.getTime() + LEASE_MS);
      const claimed = await this.worker.claimTranslation(category, now, lease);
      if (!claimed) continue;
      let name: string;
      try {
        name = await this.translator.translate(category.name, category.locale);
      } catch {
        await this.worker.markTranslationFailed(category, lease);
        this.logger.warn(`Category ${category.categoryId} (${category.locale}) translation failed; an administrator can retry`);
        continue;
      }
      await this.worker.completeTranslation(category, lease, name);
    }
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { PrismaTransactionHost } from '#src/infrastructure/database/cls-transaction-runner.js';
import { ConsentRepository } from '#src/modules/administration/compliance/services/contracts/consent.repository.js';
import type { ConsentPurpose, NewAccountConsent } from '#src/modules/administration/compliance/models/consent.model.js';

@Injectable()
export class PrismaConsentRepository extends ConsentRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {
    super();
  }

  async append(consent: NewAccountConsent): Promise<void> {
    await this.txHost.tx.consent.create({ data: consent });
  }

  async latestDecision(userId: string, purpose: ConsentPurpose): Promise<boolean | null> {
    const latest = await this.txHost.tx.consent.findFirst({
      where: { userId, purpose },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { granted: true },
    });
    return latest?.granted ?? null;
  }
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidInputError } from '#src/common/errors/business-errors.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';
import type { CategoryLanguage } from '#src/modules/catalog/category/models/category.model.js';
import { CategoryLanguageService } from '#src/modules/catalog/category/services/category-language.service.js';
import type { CategoryLanguageRepository } from '#src/modules/catalog/category/services/contracts/category-language.repository.js';
import type { CategoryTranslationRepository } from '#src/modules/catalog/category/services/contracts/category-translation.repository.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

function language(enabled: boolean, generation = 1): CategoryLanguage {
  return { locale: 'fr', name: 'Français', enabled, generation, createdAt: new Date(0), updatedAt: new Date(0) };
}

describe('CategoryLanguageService.setEnabled audit (ticket 89, AC06)', () => {
  let audit: InMemoryAuditLog;
  let service: CategoryLanguageService;
  const languages = {
    acquireCategoryLanguageWriteLock: vi.fn(),
    findCategoryLanguage: vi.fn(),
    updateCategoryLanguage: vi.fn(),
  };
  const translations = {
    updateCategoryTranslationGeneration: vi.fn(),
    findCategorySourceVersions: vi.fn().mockResolvedValue([]),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    audit = new InMemoryAuditLog();
    service = new CategoryLanguageService(
      languages as unknown as CategoryLanguageRepository,
      translations as unknown as CategoryTranslationRepository,
      audit.runner,
      audit,
    );
  });

  it('records category-language.update keyed by the locale with the enabled flag before and after', async () => {
    languages.findCategoryLanguage.mockResolvedValue(language(false));
    languages.updateCategoryLanguage.mockResolvedValue(language(true, 2));

    await service.setEnabled('fr', true, ACTOR);

    expect(audit.entries).toEqual([
      {
        actorUserId: ACTOR,
        action: 'category-language.update',
        entityType: 'category-language',
        entityId: 'fr',
        before: { enabled: false },
        after: { enabled: true },
      },
    ]);
  });

  it('a request that changes nothing still records one row with empty changes', async () => {
    languages.findCategoryLanguage.mockResolvedValue(language(true));

    await service.setEnabled('fr', true, ACTOR);

    expect(languages.updateCategoryLanguage).not.toHaveBeenCalled();
    expect(audit.entries).toEqual([expect.objectContaining({ entityId: 'fr', before: {}, after: {} })]);
  });

  it('an unconfigured or unsupported locale records nothing', async () => {
    languages.findCategoryLanguage.mockResolvedValue(null);

    await expect(service.setEnabled('fr', true, ACTOR)).rejects.toThrow(InvalidInputError);
    await expect(service.setEnabled('xx', true, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(audit.entries).toEqual([]);
  });
});

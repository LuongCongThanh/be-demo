import { InvalidInputError, NotFoundError, UnprocessableError } from '#src/common/errors/business-errors.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminCategoryImageService } from '#src/modules/catalog/category/services/admin-category-image.service.js';
import { CategoryImageSlot } from '#src/modules/catalog/category/models/image/category-image-slot.enum.js';
import type { ImageStorage, StoredImage } from '#src/infrastructure/storage/storage.port.js';
import type { CategoryRepository } from '#src/modules/catalog/category/services/contracts/category.repository.js';
import type { CategoryWithTranslations } from '#src/modules/catalog/category/models/category.model.js';
import { InMemoryAuditLog } from '#src/infrastructure/audit/testing/in-memory-audit-log.js';

const ACTOR = '00000000-0000-4000-8000-0000000000ad';

const id = '550e8400-e29b-41d4-a716-446655440000';
const key = `categories/${id}/banner/550e8400-e29b-41d4-a716-446655440001`;
const findCategoryId = vi.fn(async (_id: string): Promise<string | null> => id);
const updateCategoryImage = vi.fn(async (_id: string, _slot: CategoryImageSlot, storageKey: string | null): Promise<CategoryWithTranslations> => ({
  id,
  parentId: null,
  name: 'Áo',
  slug: 'ao',
  description: null,
  sourceVersion: 0,
  nameEn: null,
  translationStatus: 'PENDING',
  translationVersion: 0,
  translationLeaseUntil: null,
  thumbnailStorageKey: null,
  bannerStorageKey: storageKey,
  sortOrder: 0,
  isVisible: true,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  translations: [],
}));
const findCategoryWithTranslations = vi.fn(async (_id: string) => ({ id, thumbnailStorageKey: null, bannerStorageKey: null }));
const repository = { findCategoryId, findCategoryWithTranslations, updateCategoryImage } as unknown as CategoryRepository;
const findImage = vi.fn(async (_key: string): Promise<StoredImage | null> => null);
const publicUrl = vi.fn((_key: string): string | null => null);
const signUpload = vi.fn();
const storage: ImageStorage = { findImage, publicUrl, signUpload, destroy: vi.fn() };
let audit = new InMemoryAuditLog();
let service = new AdminCategoryImageService(repository, storage, audit.runner, audit);

beforeEach(() => {
  vi.resetAllMocks();
  findCategoryId.mockResolvedValue(id);
  audit = new InMemoryAuditLog();
  service = new AdminCategoryImageService(repository, storage, audit.runner, audit);
});
describe('category media validation', () => {
  it.each([null, { bytes: 0, format: 'jpg' }, { bytes: 5 * 1024 * 1024 + 1, format: 'jpg' }, { bytes: 1024, format: 'svg' }])(
    'rejects missing, oversized or unsupported stored content',
    async (image) => {
      findImage.mockResolvedValue(image);
      await expect(service.set(id, CategoryImageSlot.BANNER, key, ACTOR)).rejects.toThrow(UnprocessableError);
      expect(updateCategoryImage).not.toHaveBeenCalled();
    },
  );
  it.each([
    key.replace('/banner/', '/thumbnail/'),
    key.replace(id, '550e8400-e29b-41d4-a716-446655440099'),
    `${key}/../other`,
    'https://external.test/image.jpg',
  ])('rejects keys outside the category and slot namespace', async (badKey) => {
    await expect(service.set(id, CategoryImageSlot.BANNER, badKey, ACTOR)).rejects.toThrow(InvalidInputError);
    expect(findImage).not.toHaveBeenCalled();
  });
  it('persists an uploaded image key only after verifying the stored content', async () => {
    findImage.mockResolvedValue({ bytes: 1024, format: 'webp' });
    await expect(service.set(id, CategoryImageSlot.BANNER, key, ACTOR)).resolves.toMatchObject({
      bannerStorageKey: key,
    });
    expect(updateCategoryImage).toHaveBeenCalledWith(id, CategoryImageSlot.BANNER, key);
  });
  it('clears a slot without depending on storage availability', async () => {
    await expect(service.set(id, CategoryImageSlot.BANNER, null, ACTOR)).resolves.toMatchObject({ bannerStorageKey: null });
    expect(findImage).not.toHaveBeenCalled();
  });
  it('does not sign an upload for a missing category', async () => {
    findCategoryId.mockResolvedValue(null);
    await expect(service.presign(id, CategoryImageSlot.BANNER)).rejects.toThrow(NotFoundError);
    expect(signUpload).not.toHaveBeenCalled();
  });
});

describe('ADR 0005: setting a Category image is audited (ticket 89)', () => {
  it('records category.image-update with the slot key before and after', async () => {
    findImage.mockResolvedValue({ bytes: 1024, format: 'webp' });
    await service.set(id, CategoryImageSlot.BANNER, key, ACTOR);
    expect(audit.entries).toEqual([
      expect.objectContaining({
        actorUserId: ACTOR,
        action: 'category.image-update',
        entityType: 'category',
        entityId: id,
        before: { bannerStorageKey: null },
        after: { bannerStorageKey: key },
      }),
    ]);
  });
  it('records nothing when the image is rejected', async () => {
    findImage.mockResolvedValue(null);
    await expect(service.set(id, CategoryImageSlot.BANNER, key, ACTOR)).rejects.toThrow(UnprocessableError);
    expect(audit.entries).toEqual([]);
  });
});

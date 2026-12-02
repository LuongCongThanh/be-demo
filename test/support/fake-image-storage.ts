import { ImageStorage, type SignedUpload, type StoredImage } from '#src/infrastructure/storage/storage.port.js';

const DEFAULT_IMAGE: StoredImage = { bytes: 1024, format: 'jpg' };

/**
 * Kho ảnh giả cho e2e. Mặc định mọi key coi như đã upload một JPEG 1 KB và xoá luôn thành công,
 * nên spec không quan tâm tới kho ảnh không phải cấu hình gì.
 * Spec về ảnh đặt kết quả `findImage` theo key, cho `destroy` ném lỗi, và đọc lại các key đã ký, đã xoá.
 */
export class FakeImageStorage extends ImageStorage {
  readonly signedKeys: string[] = [];
  readonly destroyedKeys: string[] = [];
  private readonly images = new Map<string, StoredImage | null>();
  private destroyError: Error | null = null;

  publicUrl(): string | null {
    return null;
  }

  signUpload(storageKey: string): SignedUpload {
    this.signedKeys.push(storageKey);
    return {
      uploadUrl: 'https://storage.test/upload',
      fields: { key: storageKey },
      expiresAt: new Date(Date.now() + 10 * 60_000),
    };
  }

  findImage(storageKey: string): Promise<StoredImage | null> {
    return Promise.resolve(this.images.has(storageKey) ? (this.images.get(storageKey) ?? null) : DEFAULT_IMAGE);
  }

  destroy(storageKey: string): Promise<void> {
    if (this.destroyError) return Promise.reject(this.destroyError);
    this.destroyedKeys.push(storageKey);
    return Promise.resolve();
  }

  /** Kết quả `findImage` cho một key; `null` nghĩa là chưa có file. */
  setImage(storageKey: string, image: StoredImage | null): void {
    this.images.set(storageKey, image);
  }

  /** Từ giờ `destroy` ném `error` (truyền `null` để trở lại bình thường). */
  failDestroy(error: Error | null = new Error('storage unavailable')): void {
    this.destroyError = error;
  }
}

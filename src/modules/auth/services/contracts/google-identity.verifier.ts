export interface GoogleIdentity {
  subject?: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
}

/** Kiểm tra Google ID token. */
export abstract class GoogleIdentityVerifier {
  /** `null` khi token không hợp lệ (chữ ký, audience hay hạn). */
  abstract verify(idToken: string, clientId: string): Promise<GoogleIdentity | null>;
}

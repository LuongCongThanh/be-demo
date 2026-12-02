import {
  GoogleIdentityVerifier,
  type GoogleIdentity,
} from '#src/modules/identity/auth/application/ports/google-identity.verifier.js';

/**
 * Google ID tokens for e2e: each `idToken` maps to a `GoogleIdentity`; an unknown token is invalid (`null`).
 * Records the `clientId` of every call so a test can check the Backend passed its configured client.
 */
export class FakeGoogleIdentityVerifier extends GoogleIdentityVerifier {
  readonly clientIds: string[] = [];
  private readonly identities = new Map<string, GoogleIdentity>();

  /** Registers a token; returns it for the test to send. */
  register(identity: GoogleIdentity, idToken = `google-${crypto.randomUUID()}`): string {
    this.identities.set(idToken, identity);
    return idToken;
  }

  verify(idToken: string, clientId: string): Promise<GoogleIdentity | null> {
    this.clientIds.push(clientId);
    return Promise.resolve(this.identities.get(idToken) ?? null);
  }
}

import { Injectable } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import {
  GoogleIdentityVerifier,
  type GoogleIdentity,
} from '#src/modules/identity/auth/application/ports/google-identity.verifier.js';

@Injectable()
export class GoogleOAuthIdentityVerifier extends GoogleIdentityVerifier {
  async verify(idToken: string, clientId: string): Promise<GoogleIdentity | null> {
    const ticket = await new OAuth2Client(clientId).verifyIdToken({ idToken, audience: clientId }).catch(() => null);
    const payload = ticket?.getPayload();
    if (!payload) return null;
    return {
      subject: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified,
      name: payload.name,
    };
  }
}

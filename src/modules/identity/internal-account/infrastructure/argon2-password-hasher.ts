import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PasswordHasher } from '#src/modules/identity/internal-account/application/ports/password-hasher.js';

@Injectable()
export class Argon2PasswordHasher extends PasswordHasher {
  hash(rawPassword: string): Promise<string> {
    return argon2.hash(rawPassword);
  }
}

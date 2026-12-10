import { describe, expect, it } from 'vitest';
import { Logger } from '@nestjs/common';
import { sendBestEffort } from '#src/modules/auth/utils/send-best-effort.util.js';

class RecordingLogger extends Logger {
  readonly lines: unknown[][] = [];
  override error(...args: unknown[]): void {
    this.lines.push(args);
  }
}

/** Shape of a nodemailer "recipient rejected" error: the address is in the message, `rejected`, `response` and the stack. */
function smtpRecipientRejected(): Error {
  const err = new Error("Can't send mail - all recipients were rejected: 550 5.1.1 <Khach.Hang+tag@Example.vn>: user unknown");
  return Object.assign(err, {
    code: 'EENVELOPE',
    responseCode: 550,
    response: '550 5.1.1 <Khach.Hang+tag@Example.vn>: user unknown',
    rejected: ['Khach.Hang+tag@Example.vn'],
  });
}

describe('sendBestEffort', () => {
  it('report risk #5: logs a mail failure without the recipient address anywhere in what is logged', async () => {
    const logger = new RecordingLogger();

    await sendBestEffort(logger, () => Promise.reject(smtpRecipientRejected()), 'Failed to send a password email to account #u1');

    expect(logger.lines).toHaveLength(1);
    const logged = JSON.stringify(logger.lines);
    expect(logged).not.toMatch(/example\.vn/i);
    expect(logged).not.toContain('Khach.Hang');
    expect(logged).toContain('Failed to send a password email to account #u1');
    // Enough left to diagnose: the error name, the SMTP code and the redacted reply.
    expect(logged).toContain('EENVELOPE');
    expect(logged).toContain('550 5.1.1 <[email]>: user unknown');
  });

  it('does not throw when sending fails, and logs nothing when it succeeds', async () => {
    const logger = new RecordingLogger();

    await expect(sendBestEffort(logger, () => Promise.resolve(), 'unused')).resolves.toBeUndefined();
    await expect(sendBestEffort(logger, () => Promise.reject(new Error('down')), 'Failed')).resolves.toBeUndefined();
    expect(logger.lines).toHaveLength(1);
  });
});

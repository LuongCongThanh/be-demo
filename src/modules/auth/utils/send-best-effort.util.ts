import type { Logger } from '@nestjs/common';

// Split on characters an address never contains (whitespace, brackets, quotes, separators) and drop every piece
// with an `@`, so `<a@b>` in an SMTP reply becomes `<[email]>`. Linear, no backtracking; over-redacting only costs
// log detail.
const ADDRESS_DELIMITERS = /([\s<>"',;:()[\]]+)/;

const redactEmails = (text: string): string =>
  text
    .split(ADDRESS_DELIMITERS)
    .map((piece) => (piece.includes('@') ? '[email]' : piece))
    .join('');

/**
 * Mailer errors carry the recipient (nodemailer: message and `response` echo the SMTP reply, `rejected` lists the
 * address, the stack repeats the message), so only a redacted description is logged, never the error object.
 */
function describeMailError(err: unknown): string {
  if (!(err instanceof Error)) return `Non-Error thrown (${typeof err})`;
  const { code, responseCode } = err as Error & { code?: unknown; responseCode?: unknown };
  const tags = [code, responseCode].filter((tag) => typeof tag === 'string' || typeof tag === 'number');
  const name = tags.length ? `${err.name} [${tags.join(' ')}]` : err.name;
  const head = `${name}: ${err.message}`;
  const frames = (err.stack ?? '').split('\n').filter((line) => line.trimStart().startsWith('at '));
  return redactEmails([head, ...frames].join('\n'));
}

// Dùng chung cho mọi lần gửi mail "best effort": lỗi chỉ log lại, không
// throw — caller (register/resendActivation/forgotPassword) đã hoàn tất
// phần việc chính của mình (tạo user / tạo token mới), gửi mail thất bại
// không nên làm fail cả request đó. `errorMessage` không được chứa email: dùng id Tài khoản.
export async function sendBestEffort(logger: Logger, send: () => Promise<void>, errorMessage: string): Promise<void> {
  try {
    await send();
  } catch (err) {
    logger.error(errorMessage, describeMailError(err));
  }
}

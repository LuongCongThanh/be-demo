import { sec } from '#src/security/authorization/permissions/permissions.guard.js'; // top-level paths rule
import { n } from '@nestjs/common/internal.js'; // deep @nestjs path
import { g } from '#src/generated/prisma/client.js'; // generated
import { i } from '#src/infrastructure/database/prisma.service.js'; // nested infra
import { t } from '#src/infrastructure/x.js'; // direct child infra
export { sec, n, g, i, t };

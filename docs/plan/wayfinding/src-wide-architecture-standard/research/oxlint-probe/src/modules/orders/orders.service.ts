import { P } from '#src/infrastructure/database/prisma.service.js'; // OK (not controller)
import { a } from '#src/modules/orders/internal/a.js'; // OK same module
import { b } from '#src/modules/users/internal/b.js'; // EXPECT rule3
import { c } from '#src/modules/users/users.service.js'; // EXPECT rule3
import { d } from '#src/modules/users/index.js'; // public barrel, EXPECT rule3 too (pattern is blunt)
export { P, a, b, c, d };

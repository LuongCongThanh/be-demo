import { a } from '#src/modules/orders/internal/a.js'; // EXPECT rule3
import { s } from '#src/modules/users/internal/s.js'; // OK same module
import { sec } from '#src/security/authorization/permissions/permissions.guard.js'; // EXPECT top-level paths rule
export { a, s, sec };

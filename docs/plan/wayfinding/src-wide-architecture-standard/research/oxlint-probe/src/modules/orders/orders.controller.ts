import { P } from '#src/infrastructure/database/prisma.service.js'; // EXPECT rule2
import { Q } from '#src/infrastructure/database/other.js'; // OK for rule2
import { Injectable } from '@nestjs/common'; // OK (not domain)
export { P, Q, Injectable };

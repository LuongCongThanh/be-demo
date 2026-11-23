import { Injectable } from '@nestjs/common'; // EXPECT rule1
import { x } from '#src/infrastructure/database/prisma.service.js'; // EXPECT rule1
import { Prisma } from '#src/generated/prisma/client.js'; // EXPECT rule1
import { y } from '#src/modules/orders/domain/other.js'; // OK
import { z } from 'node:fs'; // OK
export { Injectable, x, Prisma, y, z };

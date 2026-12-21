import { Global, Module } from '@nestjs/common';
import { CatalogModule } from '#src/modules/catalog/catalog.module.js';
import { CatalogService } from '#src/modules/catalog/services/catalog.service.js';
import { UserProfileModule } from '#src/modules/user-profile/user-profile.module.js';
import { UserProfileService } from '#src/modules/user-profile/services/user-profile.service.js';
import { ActorDirectory } from '#src/modules/inventory/services/contracts/actor-directory.port.js';
import { VariantDirectory } from '#src/modules/inventory/services/contracts/variant-directory.port.js';

/**
 * Composition root ghép Port `VariantDirectory`, `ActorDirectory` của `inventory` vào `CatalogService` và
 * `UserProfileService` (ADR 0035). `inventory` không import hai module đó; `useFactory` có kiểu trả là Port để trình
 * biên dịch kiểm hai bên còn khớp. `@Global` để `InventoryModule` nhận Port mà không import `catalog`, vốn đã import
 * `inventory`.
 */
@Global()
@Module({
  imports: [CatalogModule, UserProfileModule],
  providers: [
    {
      provide: VariantDirectory,
      useFactory: (catalog: CatalogService): VariantDirectory => ({
        search: (query) => catalog.searchVariantCards(query),
        describe: (variantIds) => catalog.getVariantCards(variantIds),
      }),
      inject: [CatalogService],
    },
    {
      provide: ActorDirectory,
      useFactory: (profiles: UserProfileService): ActorDirectory => profiles,
      inject: [UserProfileService],
    },
  ],
  exports: [VariantDirectory, ActorDirectory],
})
export class InventoryDirectoriesModule {}

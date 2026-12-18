# 123-catalog-product-layering-cleanup: evidence index

The committed test files below contain the assertion-level evidence. Execution logs are local-only and excluded by the repository's `logs` ignore rule; CI reruns these checks.

| AC | Test / check | Kind | Result | Assertion source |
| --- | --- | --- | --- | --- |
| AC01 | Admin and Storefront product application results | unit | PASS | `src/modules/catalog/product/services/product.service.spec.ts` |
| AC01 | Admin image and product response mapping | e2e | PASS | `test/admin/catalog/product-images.e2e-spec.ts`; `test/admin/catalog/products.e2e-spec.ts` |
| AC01 | Storefront product response mapping | e2e | PASS | `test/storefront/catalog/products.e2e-spec.ts` |
| AC01 | Admin product garment and detail behavior | unit | PASS | `src/modules/catalog/product/services/admin-product.service-garment.spec.ts`; `src/modules/catalog/product/services/admin-product.service.spec.ts` |
| AC01-AC02 | Active-variant stats and availability | unit | PASS | `src/modules/catalog/product/services/product.service.spec.ts` |
| AC01-AC04-AC08 | Lifecycle behavior and lock ordering | unit | PASS | `src/modules/catalog/product/services/admin-product.service-lifecycle.spec.ts` |
| AC01-AC08 | Image locking and response mapping | unit | PASS | `src/modules/catalog/product/services/admin-product-image.service.spec.ts` |
| AC02-AC07 | Offering stats, publishability, and mapping | unit | PASS | `src/modules/catalog/product/services/admin-product.service-offering.spec.ts`; `src/modules/catalog/product/api/mappers/product-offering.mapper.spec.ts` |
| AC03 | Service/controller suffix convention | unit | PASS | `scripts/check-conventions.spec.ts` |
| AC03 | Conventions check | check | PASS | `delivery.config.json` (`conventions:check`) |
| AC01-AC08 | Architecture boundaries and Swagger contract | check | PASS | `verification.json` |
| AC05-AC06 | Offering input conversion and renamed module | unit | PASS | `src/modules/catalog/product/models/product-offering-input.spec.ts` |
| — | Full required verification gate, including formatting and migration drift | check | PASS | `verification.json` |

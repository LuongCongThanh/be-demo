-- R11: table names are plural snake_case. Rename keeps data, indexes and constraints.
ALTER TABLE "inventory" RENAME TO "inventories";
ALTER TABLE "inventories" RENAME CONSTRAINT "inventory_pkey" TO "inventories_pkey";
ALTER TABLE "inventories" RENAME CONSTRAINT "inventory_variant_id_fkey" TO "inventories_variant_id_fkey";
ALTER INDEX "inventory_variant_id_key" RENAME TO "inventories_variant_id_key";

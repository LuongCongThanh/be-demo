-- CreateEnum
CREATE TYPE "GarmentType" AS ENUM ('JACKET', 'TROUSERS', 'WAISTCOAT', 'SHIRT', 'SUIT');

-- CreateEnum
CREATE TYPE "Fit" AS ENUM ('SLIM', 'REGULAR', 'LOOSE');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "fit" "Fit",
ADD COLUMN     "garment_type" "GarmentType";


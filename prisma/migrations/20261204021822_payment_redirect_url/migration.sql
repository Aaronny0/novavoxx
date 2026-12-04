-- DropIndex
DROP INDEX "product_translations_search_trgm";

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "redirectUrl" TEXT;

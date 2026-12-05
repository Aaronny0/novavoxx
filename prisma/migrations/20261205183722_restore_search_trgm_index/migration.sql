-- CreateIndex
CREATE INDEX "product_translations_search_trgm" ON "product_translations" USING GIN ("searchText" gin_trgm_ops);

-- Search: trigram matching for titles, names and publishers (fuzzy and substring search).
-- pg_trgm lives in the "extensions" schema, as Supabase recommends (its security advisor flags extensions in
-- public). Queries call it schema-qualified (extensions.word_similarity), so search_path doesn't matter.
-- Prisma ignores these indexes when diffing, like the partial indexes in the init migration.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE INDEX "Work_title_trgm_idx" ON "Work" USING gin ("title" extensions.gin_trgm_ops);
CREATE INDEX "Work_titleUr_trgm_idx" ON "Work" USING gin ("titleUr" extensions.gin_trgm_ops);
CREATE INDEX "Edition_titleAsPrinted_trgm_idx" ON "Edition" USING gin ("titleAsPrinted" extensions.gin_trgm_ops);
CREATE INDEX "Contributor_name_trgm_idx" ON "Contributor" USING gin ("name" extensions.gin_trgm_ops);
CREATE INDEX "Publisher_name_trgm_idx" ON "Publisher" USING gin ("name" extensions.gin_trgm_ops);

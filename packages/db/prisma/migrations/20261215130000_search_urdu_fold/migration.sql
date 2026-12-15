-- Urdu search: match however Urdu was typed (with or without vowel marks, Arabic-keyboard letters).
-- app.urdu_fold() must stay identical to foldUrdu() in packages/shared/src/search.ts; an API test compares them.
-- The "app" schema is private: Supabase's Data API only exposes public.

CREATE SCHEMA IF NOT EXISTS app;

CREATE FUNCTION app.urdu_fold(t text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  SET search_path = ''
AS $$
  SELECT lower(regexp_replace(btrim(regexp_replace(
    -- Arabic-keyboard letters → Urdu: ي ى → ی, ك → ک, ه ۂ → ہ, أ إ → ا, ۓ → ے
    translate(normalize(t, NFC), E'يىكهۂأإۓ', E'ییکہہااے'),
    -- tatweel, vowel and combining marks, superscript alef, Quranic marks
    E'[ـً-ٰٟۖ-ۭ]', '', 'g')), E'\\s+', ' ', 'g'))
$$;

DROP INDEX "Work_titleUr_trgm_idx";
CREATE INDEX "Work_titleUr_fold_trgm_idx" ON "Work" USING gin (app.urdu_fold("titleUr") extensions.gin_trgm_ops);
CREATE INDEX "Edition_titleAsPrintedUr_fold_trgm_idx" ON "Edition" USING gin (app.urdu_fold("titleAsPrintedUr") extensions.gin_trgm_ops);
CREATE INDEX "Contributor_nameUr_fold_trgm_idx" ON "Contributor" USING gin (app.urdu_fold("nameUr") extensions.gin_trgm_ops);

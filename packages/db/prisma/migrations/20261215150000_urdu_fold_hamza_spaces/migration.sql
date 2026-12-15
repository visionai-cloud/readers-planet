-- app.urdu_fold() now matches foldUrdu() in packages/shared/src/search.ts exactly:
--   * yeh followed by a separate hamza (U+06CC U+0654) becomes ئ (U+0626), like the single-letter form;
--   * whitespace is one explicit set on both sides (tab, newline, vertical tab, form feed, carriage return, space,
--     no-break space) for trimming and collapsing.
-- Indexes built on the function are rebuilt, since their stored values came from the old version.

CREATE OR REPLACE FUNCTION app.urdu_fold(t text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  SET search_path = ''
AS $$
  SELECT lower(regexp_replace(regexp_replace(regexp_replace(
    replace(
      -- Arabic-keyboard letters → Urdu: ي ى → ی, ك → ک, ه ۂ → ہ, أ إ → ا, ۓ → ے
      translate(normalize(t, NFC), E'يىكهۂأإۓ', E'ییکہہااے'),
      E'یٔ', E'ئ'),
    -- tatweel, vowel and combining marks, superscript alef, Quranic marks
    E'[ـً-ٰٟۖ-ۭ]', '', 'g'),
    E'^[\t\n\x0B\f\r  ]+|[\t\n\x0B\f\r  ]+$', '', 'g'),
    E'[\t\n\x0B\f\r  ]+', ' ', 'g'))
$$;

REINDEX INDEX "Work_titleUr_fold_trgm_idx";
REINDEX INDEX "Edition_titleAsPrintedUr_fold_trgm_idx";
REINDEX INDEX "Contributor_nameUr_fold_trgm_idx";
REINDEX INDEX "Contributor_aliases_fold_trgm_idx";

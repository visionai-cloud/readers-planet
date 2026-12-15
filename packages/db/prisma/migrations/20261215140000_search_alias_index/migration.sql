-- Index contributors' other spellings for search. An array can't carry a trigram index, so app.fold_all() folds
-- every spelling into one string (joined with " | ") and the index covers that. Search calls the same function.

CREATE FUNCTION app.fold_all(spellings text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  SET search_path = ''
AS $$
  SELECT app.urdu_fold(array_to_string(spellings, ' | '))
$$;

CREATE INDEX "Contributor_aliases_fold_trgm_idx" ON "Contributor" USING gin (app.fold_all("aliases") extensions.gin_trgm_ops);

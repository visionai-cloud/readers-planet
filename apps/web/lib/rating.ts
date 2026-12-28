/**
 * Five stars for a Goodreads average (in hundredths), filled to the whole star below it (the number beside them is
 * exact): a book showing four filled stars is always in "4 stars and up", and one left out of it never shows four.
 */
export const goodreadsStars = (hundredths: number) => {
  const full = Math.min(5, Math.max(0, Math.floor(hundredths / 100)));
  return '★'.repeat(full) + '☆'.repeat(5 - full);
};

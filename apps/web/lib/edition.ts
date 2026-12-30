// Edition names live in the shared package, so the API's order lines read the same as the store.
export { editionLabel, formatLabel, languageName } from '@rp/shared/edition';

/** Languages the shop may stock that are read from the right. */
const RIGHT_TO_LEFT = new Set(['ur', 'ar', 'fa', 'sd', 'ps', 'ckb', 'ug', 'he', 'yi', 'dv']);

/** Whether a book in this language (a BCP 47 code) opens from the right, so its spine is on the right of its cover. */
export function boundOnRight(languageCode: string): boolean {
  const [language = '', ...rest] = languageCode.toLowerCase().split('-');
  // A script in the code settles it: Punjabi is `pa-Arab` in Pakistan, and `ur-Latn` is Roman Urdu.
  const script = rest.find((part) => part.length === 4);
  return script ? script === 'arab' : RIGHT_TO_LEFT.has(language);
}

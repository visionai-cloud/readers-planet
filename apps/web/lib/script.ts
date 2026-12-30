/** Whether some of the text is in the Arabic script (Urdu, Arabic, Persian): set in the Urdu face, right to left. */
export const inArabicScript = (text: string) => /\p{Script=Arabic}/u.test(text);

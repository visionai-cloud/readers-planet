import { describe, expect, it } from 'vitest';
import { storeConfig, whatsappHref } from './store';

describe('storeConfig', () => {
  it('has no WhatsApp number until one is configured', () => {
    expect(storeConfig({}).whatsapp).toBeNull();
    expect(storeConfig({ WHATSAPP_NUMBER: '' }).whatsapp).toBeNull();
  });

  it('stores the number in E.164 form', () => {
    expect(storeConfig({ WHATSAPP_NUMBER: '0300 1234567' }).whatsapp).toBe('+923001234567');
  });

  it('fails loudly on a number that is not a Pakistani mobile, rather than hiding the button', () => {
    expect(() => storeConfig({ WHATSAPP_NUMBER: '042 1234567' })).toThrow(/WHATSAPP_NUMBER/);
  });
});

describe('whatsappHref', () => {
  it('opens a chat with the message filled in', () => {
    expect(whatsappHref('+923001234567', 'Hi Readers Planet, I have a question: ')).toBe(
      'https://wa.me/923001234567?text=Hi%20Readers%20Planet%2C%20I%20have%20a%20question%3A%20',
    );
  });
});

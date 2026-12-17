import { describe, expect, it, vi } from 'vitest';
import { checkStoreConfig, storeConfig, whatsappHref, whatsappText } from './store';

describe('storeConfig', () => {
  it('has no WhatsApp number until one is configured', () => {
    expect(storeConfig({}).whatsapp).toBeNull();
    expect(storeConfig({ WHATSAPP_NUMBER: '' }).whatsapp).toBeNull();
  });

  it('stores the number in E.164 form', () => {
    expect(storeConfig({ WHATSAPP_NUMBER: '0300 1234567' }).whatsapp).toBe('+923001234567');
  });

  it('never fails a page over a bad number: it logs and leaves WhatsApp off', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(storeConfig({ WHATSAPP_NUMBER: '042 1234567' }).whatsapp).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/WHATSAPP_NUMBER/));
    log.mockRestore();
  });
});

describe('checkStoreConfig', () => {
  it('stops the server at startup on a bad number, so a typo fails the deploy rather than going unnoticed', () => {
    expect(() => checkStoreConfig({ WHATSAPP_NUMBER: '042 1234567' })).toThrow(/WHATSAPP_NUMBER/);
    expect(() => checkStoreConfig({ WHATSAPP_NUMBER: '0300 1234567' })).not.toThrow();
    expect(() => checkStoreConfig({})).not.toThrow();
  });
});

describe('whatsappHref', () => {
  it('opens a chat with the message filled in', () => {
    expect(whatsappHref('+923001234567', 'Hi Readers Planet, I have a question: ')).toBe(
      'https://wa.me/923001234567?text=Hi%20Readers%20Planet%2C%20I%20have%20a%20question%3A%20',
    );
  });
});

describe('whatsappText', () => {
  it('starts the message about what the page shows, or as a general question', () => {
    expect(whatsappText()).toBe('Hi Readers Planet, I have a question: ');
    expect(whatsappText('  ')).toBe('Hi Readers Planet, I have a question: ');
    expect(whatsappText('I have a question about Home Fire by Kamila Shamsie')).toBe(
      'Hi Readers Planet, I have a question about Home Fire by Kamila Shamsie: ',
    );
  });
});

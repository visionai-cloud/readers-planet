import { describe, expect, it } from 'vitest';
import { addressInputSchema, profilePatchSchema, signUpSchema } from './account';

const address = {
  label: 'Home',
  recipientName: ' Ayesha Khan ',
  phone: '0300 1234567',
  city: 'Lahore',
  area: 'Model Town',
  line1: 'House 1, Street 2',
  landmark: '',
  isDefault: true,
};

describe('signUpSchema', () => {
  it('needs a name, an email address and at least 8 characters of password', () => {
    expect(signUpSchema.safeParse({ name: 'Ayesha', email: 'a@example.com', password: '12345678' }).success).toBe(true);
    const bad = signUpSchema.safeParse({ name: ' ', email: 'not-an-email', password: '1234567' });
    expect(bad.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['name', 'Enter your name'],
      ['email', 'Enter an email address, like name@example.com'],
      ['password', 'Use at least 8 characters'],
    ]);
  });
});

describe('profilePatchSchema', () => {
  it('stores the mobile number in E.164, and an empty one as none', () => {
    expect(profilePatchSchema.parse({ name: 'Ayesha', phone: '0300-1234567' }).phone).toBe('+923001234567');
    expect(profilePatchSchema.parse({ name: 'Ayesha', phone: '  ' }).phone).toBeNull();
    expect(profilePatchSchema.parse({ name: 'Ayesha', phone: null }).phone).toBeNull();
  });

  it('refuses a number that is not a Pakistani mobile', () => {
    const bad = profilePatchSchema.safeParse({ name: 'Ayesha', phone: '042 3571 1234' });
    expect(bad.error?.issues[0]?.message).toBe('Enter a mobile number, like 0300 1234567');
  });
});

describe('addressInputSchema', () => {
  it('trims fields, normalizes the phone and leaves an empty landmark out', () => {
    expect(addressInputSchema.parse(address)).toEqual({
      ...address,
      recipientName: 'Ayesha Khan',
      phone: '+923001234567',
      landmark: null,
    });
  });

  it('allows no label, but only Home, Office or Other otherwise', () => {
    expect(addressInputSchema.safeParse({ ...address, label: null }).success).toBe(true);
    expect(addressInputSchema.safeParse({ ...address, label: 'Gym' }).success).toBe(false);
  });

  it('says which field is missing', () => {
    const bad = addressInputSchema.safeParse({ ...address, city: '', line1: ' ' });
    expect(bad.error?.issues.map((i) => i.message)).toEqual(['Choose the city', 'Enter the house, street and block']);
  });
});

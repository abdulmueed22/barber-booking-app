import { describe, expect, it } from 'vitest';
import { createServiceSchema, createStaffSchema, updateStaffSchema } from './catalog';

const ID = '7f1c2a4e-1d2b-4c3d-8e9f-0a1b2c3d4e5f';
const OTHER = '8f1c2a4e-1d2b-4c3d-8e9f-0a1b2c3d4e5f';

describe('catalog id lists', () => {
  it('400 on duplicate staffIds in a new service', () => {
    const result = createServiceSchema.safeParse({
      name: 'Haircut',
      durationMin: 30,
      price: 800,
      staffIds: [ID, ID],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Each id may appear once');
  });

  it('400 on duplicate serviceIds for staff', () => {
    expect(createStaffSchema.safeParse({ name: 'Ali Raza', serviceIds: [ID, ID] }).success).toBe(
      false,
    );
    expect(updateStaffSchema.safeParse({ serviceIds: [ID, OTHER, ID] }).success).toBe(false);
  });

  it('accepts distinct ids', () => {
    expect(createStaffSchema.safeParse({ name: 'Ali Raza', serviceIds: [ID, OTHER] }).success).toBe(
      true,
    );
  });
});

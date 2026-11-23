import { describe, expect, it } from 'vitest';
import {
  barberReviewsQuerySchema,
  createReviewSchema,
  myReviewsQuerySchema,
  replySchema,
  reportReviewSchema,
  reviewIdParamsSchema,
  updateReviewSchema,
} from './review';

describe('createReviewSchema', () => {
  it('rating must be an integer 1 to 5', () => {
    for (const rating of [1, 3, 5, '4']) {
      expect(createReviewSchema.safeParse({ rating }).success).toBe(true);
    }
    for (const rating of [0, 6, 4.5, 'x', null]) {
      const result = createReviewSchema.safeParse({ rating });
      expect({ rating, ok: result.success }).toEqual({ rating, ok: false });
    }
    expect(createReviewSchema.safeParse({}).success).toBe(false);
  });

  it('comment trims and empty becomes null', () => {
    expect(createReviewSchema.parse({ rating: 5, comment: '  Great fade  ' })).toEqual({
      rating: 5,
      comment: 'Great fade',
    });
    expect(createReviewSchema.parse({ rating: 5, comment: '   ' })).toEqual({
      rating: 5,
      comment: null,
    });
    expect(createReviewSchema.parse({ rating: 5 })).toEqual({ rating: 5 });
  });

  it('comment over 1000 characters fails', () => {
    expect(createReviewSchema.safeParse({ rating: 4, comment: 'a'.repeat(1000) }).success).toBe(
      true,
    );
    expect(createReviewSchema.safeParse({ rating: 4, comment: 'a'.repeat(1001) }).success).toBe(
      false,
    );
  });

  it('unknown keys are rejected', () => {
    expect(createReviewSchema.safeParse({ rating: 4, shopId: 'x' }).success).toBe(false);
    expect(updateReviewSchema.safeParse({ rating: 4, isHidden: false }).success).toBe(false);
    expect(replySchema.safeParse({ reply: 'Thanks', extra: 1 }).success).toBe(false);
    expect(reportReviewSchema.safeParse({ reason: 'spam', count: 2 }).success).toBe(false);
    expect(myReviewsQuerySchema.safeParse({ tab: 'past' }).success).toBe(false);
    expect(barberReviewsQuerySchema.safeParse({ sort: 'rating' }).success).toBe(false);
  });
});

describe('updateReviewSchema', () => {
  it('update needs rating or comment', () => {
    expect(updateReviewSchema.safeParse({}).success).toBe(false);
    expect(updateReviewSchema.parse({ rating: 3 })).toEqual({ rating: 3 });
    expect(updateReviewSchema.parse({ comment: null })).toEqual({ comment: null });
    expect(updateReviewSchema.parse({ comment: ' ' })).toEqual({ comment: null });
  });
});

describe('replySchema', () => {
  it('needs 2 to 1000 characters after trimming', () => {
    expect(replySchema.safeParse({ reply: ' a ' }).success).toBe(false);
    expect(replySchema.parse({ reply: ' Thanks ' })).toEqual({ reply: 'Thanks' });
    expect(replySchema.safeParse({ reply: 'a'.repeat(1001) }).success).toBe(false);
  });
});

describe('reportReviewSchema', () => {
  it('report other needs details', () => {
    expect(reportReviewSchema.safeParse({ reason: 'other' }).success).toBe(false);
    expect(reportReviewSchema.safeParse({ reason: 'other', details: ' ab ' }).success).toBe(false);
    expect(reportReviewSchema.parse({ reason: 'other', details: 'Not my shop' })).toEqual({
      reason: 'other',
      details: 'Not my shop',
    });
    expect(reportReviewSchema.parse({ reason: 'spam' })).toEqual({ reason: 'spam' });
  });

  it('rejects an unknown reason and long details', () => {
    expect(reportReviewSchema.safeParse({ reason: 'rude' }).success).toBe(false);
    expect(reportReviewSchema.safeParse({ reason: 'fake', details: 'a'.repeat(201) }).success).toBe(
      false,
    );
  });
});

describe('query and params schemas', () => {
  it('apply defaults', () => {
    expect(myReviewsQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(barberReviewsQuerySchema.parse({ rating: '3' })).toEqual({
      reply: 'all',
      rating: 3,
      page: 1,
      limit: 10,
    });
  });

  it('reject bad values', () => {
    expect(barberReviewsQuerySchema.safeParse({ rating: '6' }).success).toBe(false);
    expect(barberReviewsQuerySchema.safeParse({ reply: 'some' }).success).toBe(false);
    expect(myReviewsQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(reviewIdParamsSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
  });
});

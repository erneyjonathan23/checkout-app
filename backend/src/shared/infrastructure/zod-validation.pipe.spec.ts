import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(
    z.object({
      name: z.string().trim().min(2),
      nested: z.object({ n: z.number() }),
    }),
  );

  it('returns the cleaned value', () => {
    expect(pipe.transform({ name: '  Ana ', nested: { n: 1 } })).toEqual({
      name: 'Ana',
      nested: { n: 1 },
    });
  });

  it('answers 400 with every invalid field', () => {
    try {
      pipe.transform({ name: 'A', nested: { n: 'x' } });
      fail('expected an exception');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const body = (error as BadRequestException).getResponse() as {
        errors: { field: string }[];
      };
      expect(body.errors.map((e) => e.field)).toEqual(['name', 'nested.n']);
    }
  });
});

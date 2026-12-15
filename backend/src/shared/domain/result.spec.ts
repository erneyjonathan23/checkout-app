import {
  andThen,
  andThenAsync,
  err,
  fromNullable,
  map,
  mapErr,
  match,
  ok,
  Result,
} from './result';

describe('Result', () => {
  const success: Result<number, string> = ok(2);
  const failure: Result<number, string> = err('boom');

  it('builds ok and err values', () => {
    expect(success).toEqual({ ok: true, value: 2 });
    expect(failure).toEqual({ ok: false, error: 'boom' });
  });

  describe('fromNullable', () => {
    it('wraps a present value in ok', () => {
      expect(fromNullable(0, () => 'missing')).toEqual(ok(0));
    });

    it.each([null, undefined])('turns %s into err', (value) => {
      expect(fromNullable(value, () => 'missing')).toEqual(err('missing'));
    });
  });

  describe('map', () => {
    it('transforms the value on the happy track', () => {
      expect(map(success, (n) => n * 10)).toEqual(ok(20));
    });

    it('skips the function on the failure track', () => {
      const fn = jest.fn();
      expect(map(failure, fn)).toBe(failure);
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('mapErr', () => {
    it('transforms the error on the failure track', () => {
      expect(mapErr(failure, (e) => e.toUpperCase())).toEqual(err('BOOM'));
    });

    it('keeps the value on the happy track', () => {
      expect(mapErr(success, (e) => e.length)).toBe(success);
    });
  });

  describe('andThen', () => {
    const half = (n: number): Result<number, string> =>
      n % 2 === 0 ? ok(n / 2) : err('odd');

    it('chains a step that can fail', () => {
      expect(andThen(success, half)).toEqual(ok(1));
      expect(andThen(ok(3), half)).toEqual(err('odd'));
    });

    it('does not run the step after a failure', () => {
      const fn = jest.fn();
      expect(andThen(failure, fn)).toBe(failure);
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('andThenAsync', () => {
    const asyncDouble = (n: number) => Promise.resolve(ok(n * 2));

    it('chains an async step from a result or a promise', async () => {
      await expect(andThenAsync(success, asyncDouble)).resolves.toEqual(ok(4));
      await expect(
        andThenAsync(Promise.resolve(success), asyncDouble),
      ).resolves.toEqual(ok(4));
    });

    it('does not run the step after a failure', async () => {
      const fn = jest.fn();
      await expect(andThenAsync(failure, fn)).resolves.toBe(failure);
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('match', () => {
    const handlers = {
      ok: (n: number) => `value ${n}`,
      err: (e: string) => `error ${e}`,
    };

    it('runs the handler of the current track', () => {
      expect(match(success, handlers)).toBe('value 2');
      expect(match(failure, handlers)).toBe('error boom');
    });
  });
});

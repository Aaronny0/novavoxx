import { describe, expect, it, vi } from 'vitest';
import type { ArgumentsHost } from '@nestjs/common';
import { GlobalExceptionFilter } from './errors';

function run(exception: unknown) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  const host = { switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ method: 'POST', url: '/x' }) }) } as unknown as ArgumentsHost;
  new GlobalExceptionFilter().catch(exception, host);
  return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0]?.[0] };
}

describe('GlobalExceptionFilter', () => {
  it('une violation de contrainte CHECK renvoie 422 et non 500', () => {
    // Forme observée avec Prisma 7 + adaptateur pg.
    const e = Object.assign(new Error('violates check constraint "payments_amount_nonneg"'), {
      code: 'P2039',
      meta: { driverAdapterError: { cause: { kind: 'postgres', originalCode: '23514', code: '23514' } } },
    });
    const { status, body } = run(e);
    expect(status).toBe(422);
    expect(body).toMatchObject({ code: 'constraint.check' });
  });
});

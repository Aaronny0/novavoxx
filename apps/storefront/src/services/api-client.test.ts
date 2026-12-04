import { api } from './api-client';
import { ApiError } from './api-error';

const json = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('api() côté navigateur', () => {
  afterEach(() => vi.restoreAllMocks());

  it('rafraîchit la session une fois sur 401 puis rejoue la requête (y compris /auth/me)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(401, { code: 'auth.unauthenticated' }))
      .mockResolvedValueOnce(json(200, { ok: true }))
      .mockResolvedValueOnce(json(200, { id: 'u1' }));
    await expect(api('GET', '/auth/me')).resolves.toEqual({ id: 'u1' });
    expect(String(fetchMock.mock.calls[1]![0])).toContain('/api/v1/auth/refresh');
  });

  it('ne tente pas de rafraîchissement sur un échec de connexion', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json(401, { code: 'auth.invalid_credentials', message: 'Identifiants invalides' }));
    await expect(api('POST', '/auth/login', { body: {} })).rejects.toMatchObject({ status: 401, code: 'auth.invalid_credentials' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('normalise les erreurs et renvoie null pour 204', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json(409, { code: 'stock.insufficient', message: 'Stock insuffisant', details: { available: 1 } }));
    const err = await api('POST', '/cart/items', { body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'stock.insufficient', details: { available: 1 } });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api('DELETE', '/wishlist/items/x')).resolves.toBeNull();
  });
});

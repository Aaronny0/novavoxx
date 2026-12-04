/** Erreur normalisée renvoyée par l'API (code stable + message déjà localisé côté serveur ou clé traduisible). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function toApiError(res: Response): Promise<ApiError> {
  let body: { code?: string; message?: string; details?: unknown } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    /* corps non JSON */
  }
  return new ApiError(res.status, body.code ?? `http.${res.status}`, body.message ?? res.statusText, body.details);
}

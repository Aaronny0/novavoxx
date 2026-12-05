import { describe, expect, it } from 'vitest';
import { renderMail } from './mail.service';

describe('renderMail', () => {
  it('le code d’accès admin figure dans le sujet et le texte', () => {
    const m = renderMail('admin_code', 'fr', { code: '482913', minutes: 10 });
    expect(m.subject).toContain('code');
    expect(m.text).toContain('482913');
    expect(m.text).toContain('10 minutes');
  });

  it('les liens des e-mails de compte sont dans le texte', () => {
    const m = renderMail('verify_email', 'es', { url: 'http://localhost:3000/es/verificar?token=abc' });
    expect(m.subject).toBe('Confirme su dirección de correo');
    expect(m.text).toContain('http://localhost:3000/es/verificar?token=abc');
  });
});

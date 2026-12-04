import { localizeContentUrl } from './paths';

describe('localizeContentUrl', () => {
  it('traduit le premier segment de route selon la langue', () => {
    expect(localizeContentUrl('/categorie/mode', 'es')).toBe('/es/categoria/mode');
    expect(localizeContentUrl('/promotions', 'fr')).toBe('/fr/promotions');
  });
  it('laisse intactes les URL absolues et gère les valeurs vides', () => {
    expect(localizeContentUrl('https://example.com/x', 'fr')).toBe('https://example.com/x');
    expect(localizeContentUrl(null, 'fr')).toBeNull();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { ApiError } from '@/services/api-error';
import { cleanI18n, errorText, recordToArr, ResourceForm, toMajorStr, toMinor } from './kit';

describe('outils admin', () => {
  it('convertit les montants en unités mineures sans erreur d’arrondi', () => {
    expect(toMinor('129,90')).toBe(12990);
    expect(toMinor('0.1')).toBe(10);
    expect(toMinor('1000', 'JPY')).toBe(1000);
    expect(toMajorStr(12990)).toBe('129.9');
    expect(toMajorStr(null)).toBe('');
  });
  it('filtre les traductions incomplètes', () => {
    expect(recordToArr({ fr: { name: 'Mode', slug: '' }, es: { name: '  ' } }, 'name')).toEqual([{ locale: 'fr', name: 'Mode' }]);
    expect(cleanI18n({ fr: { title: 'T', subtitle: '' }, es: { title: '' } }, 'title')).toEqual({ fr: { title: 'T' } });
  });
  it('formate les erreurs de validation de l’API champ par champ', () => {
    const e = new ApiError(422, 'validation.failed', 'Données invalides', [{ path: 'variants.0.sku', message: 'Requis' }]);
    expect(errorText(e)).toBe('Données invalides — variants.0.sku : Requis');
    expect(errorText(new ApiError(422, 'product.not_publishable', 'Non publiable', ['images.none']))).toContain('aucune image');
  });
});

describe('ResourceForm', () => {
  it('convertit les champs typés avant envoi (montant, liste, nullables)', () => {
    const onSubmit = vi.fn();
    render(
      <ResourceForm
        initial={{ price: 1990, countries: ['FR'], note: null }}
        fields={[
          { name: 'price', label: 'Prix', type: 'money' },
          { name: 'countries', label: 'Pays', type: 'list', upper: true },
          { name: 'note', label: 'Note', type: 'text', nullable: true },
        ]}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByLabelText('Prix')).toHaveValue('19.9');
    fireEvent.change(screen.getByLabelText('Prix'), { target: { value: '24,50' } });
    fireEvent.change(screen.getByLabelText('Pays'), { target: { value: 'fr, mc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith({ price: 2450, countries: ['FR', 'MC'], note: null });
  });
  it('refuse un JSON invalide sans envoyer', () => {
    const onSubmit = vi.fn();
    render(<ResourceForm initial={{ v: 1 }} fields={[{ name: 'v', label: 'Valeur', type: 'json' }]} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Valeur'), { target: { value: '{oops' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('JSON invalide');
  });
});

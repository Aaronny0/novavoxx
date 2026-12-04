import { render } from '@testing-library/react';
import { Markdown } from './markdown';

describe('Markdown (contenus administrables)', () => {
  it('rend titres, listes, gras et liens sûrs', () => {
    const { container } = render(<Markdown source={'## Titre\n\n- un\n- **deux**\n\n[Contact](/fr/contact)'} />);
    expect(container.querySelector('h2')?.textContent).toBe('Titre');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('strong')?.textContent).toBe('deux');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/fr/contact');
  });
  it('n’interprète jamais de HTML brut', () => {
    const { container } = render(<Markdown source={'<img src=x onerror=alert(1)><script>alert(1)</script>'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<script>');
  });
  it('neutralise les liens javascript:', () => {
    const { container } = render(<Markdown source={'[clic](javascript:alert)'} />);
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toBe('clic');
  });
  it('ajoute noopener sur les liens externes', () => {
    const { container } = render(<Markdown source={'[site](https://example.com)'} />);
    expect(container.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

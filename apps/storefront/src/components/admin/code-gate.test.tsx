import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@/services/api-error';
import { AdminCodeGate } from './code-gate';

const api = vi.fn();
vi.mock('@/components/layout/logo', () => ({ Logo: () => null }));
vi.mock('@/services/api-client', () => ({ api: (...args: unknown[]) => api(...args) }));

beforeEach(() => api.mockReset());

describe('AdminCodeGate', () => {
  it('demande un code par e-mail puis le vérifie', async () => {
    api.mockResolvedValue(null);
    const onVerified = vi.fn();
    render(<AdminCodeGate email="admin@example.com" onVerified={onVerified} />);

    fireEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('POST', '/auth/admin-code'));
    expect(await screen.findByText(/admin@example\.com/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Code reçu par e-mail'), { target: { value: '482913' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('POST', '/auth/admin-code/verify', { body: { code: '482913' } }));
    expect(onVerified).toHaveBeenCalled();
  });

  it('affiche le message d’un code incorrect', async () => {
    api.mockResolvedValueOnce(null).mockRejectedValueOnce(new ApiError(422, 'auth.admin_code_invalid', 'Code incorrect'));
    const onVerified = vi.fn();
    render(<AdminCodeGate email="admin@example.com" onVerified={onVerified} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }));
    fireEvent.change(await screen.findByLabelText('Code reçu par e-mail'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Code incorrect');
    expect(onVerified).not.toHaveBeenCalled();
  });
});

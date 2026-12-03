import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ load: vi.fn(), remove: vi.fn() }));
vi.mock('../features/admin/api', () => ({ loadEntries: mocks.load, deleteEntry: mocks.remove, saveEntry: vi.fn(), message: (error: Error) => error.message }));
vi.mock('../features/admin/SubmissionCatalog', () => ({ SubmissionCatalog: () => null }));
import { WaitlistManager } from '../features/admin/WaitlistManager';
beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue([{ id: 'entry-1', instagram: '@artist', email: 'test@example.com', idea: 'a tattoo', status: 'new', notes: '', created_at: '2026-12-03' }]);
  mocks.remove.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());
it('does not delete after canceling the confirmation', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<WaitlistManager />);
  await userEvent.click(await screen.findByRole('button', { name: 'delete submission from @artist' }));
  expect(mocks.remove).not.toHaveBeenCalled();
});
it('deletes only the confirmed submission and clears its selected details', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<WaitlistManager />);
  await userEvent.click(await screen.findByRole('button', { pressed: false }));
  mocks.load.mockResolvedValue([]);
  await userEvent.click(screen.getByRole('button', { name: 'delete submission from @artist' }));
  await waitFor(() => expect(mocks.remove).toHaveBeenCalledExactlyOnceWith('entry-1'));
  expect(await screen.findByText('no submissions yet.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: '@artist' })).not.toBeInTheDocument();
});
it('keeps the submission and displays a failed deletion', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  mocks.remove.mockRejectedValue(new Error('deletion failed'));
  render(<WaitlistManager />);
  await userEvent.click(await screen.findByRole('button', { name: 'delete submission from @artist' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('deletion failed');
  expect(screen.getByRole('button', { name: 'delete submission from @artist' })).toBeInTheDocument();
});

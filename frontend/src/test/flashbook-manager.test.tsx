import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ load: vi.fn(), remove: vi.fn(), reorder: vi.fn() }));
vi.mock('../features/admin/api', () => ({
  loadDesigns: mocks.load, deleteDesign: mocks.remove, reorder: mocks.reorder,
  resolveAssets: async (assets: unknown[]) => assets.map(() => ({ previews: [{ src: '/preview.png' }], url: '/original.png' })),
  newDesign: vi.fn(), replaceDesign: vi.fn(), setPublication: vi.fn(), message: (error: Error) => error.message,
}));
vi.mock('../features/admin/media', () => ({ uploadMedia: vi.fn() }));
vi.mock('../features/admin/AssetPicker', () => ({ AssetPicker: () => null }));
import { FlashbookManager, moveDesignTo } from '../features/admin/FlashbookManager';
const designs = [
  { id: 'a', status: 'published', asset: {}, sort_order: 1 },
  { id: 'hidden', status: 'draft', asset: {}, sort_order: 2 },
  { id: 'b', status: 'published', asset: {}, sort_order: 3 },
  { id: 'c', status: 'published', asset: {}, sort_order: 4 },
];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue(designs);
  mocks.remove.mockResolvedValue(undefined);
  mocks.reorder.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());
it('moves in both directions and keeps hidden designs in their slots when filtered', () => {
  expect(moveDesignTo(designs, 'a', 'c', 'all').map(d => d.id)).toEqual(['hidden', 'b', 'c', 'a']);
  expect(moveDesignTo(designs, 'c', 'a', 'all').map(d => d.id)).toEqual(['c', 'a', 'hidden', 'b']);
  expect(moveDesignTo(designs, 'a', 'c', 'published').map(d => d.id)).toEqual(['b', 'hidden', 'c', 'a']);
  expect(moveDesignTo(designs, 'a', 'a', 'all')).toBe(designs);
  expect(moveDesignTo(designs, 'missing', 'a', 'all')).toBe(designs);
});
async function dragFirstToLast() {
  const first = await screen.findByRole('article', { name: 'design 01' });
  const last = screen.getByRole('article', { name: 'design 03' });
  const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
  fireEvent.dragStart(first, { dataTransfer });
  fireEvent.dragOver(last, { dataTransfer });
  expect(last).toHaveClass('is-drop-target');
  fireEvent.drop(last, { dataTransfer });
}
it('saves a mouse drop with all ids and updates the displayed numbering', async () => {
  render(<FlashbookManager />);
  await screen.findByRole('article', { name: 'design 01' });
  mocks.load.mockResolvedValue([designs[1], designs[2], designs[3], designs[0]]);
  await dragFirstToLast();
  await waitFor(() => expect(mocks.reorder).toHaveBeenCalledExactlyOnceWith('flashbook', ['hidden', 'b', 'c', 'a']));
  expect(await screen.findByRole('status')).toHaveTextContent('saved.');
  expect(screen.getAllByRole('article').map(el => el.getAttribute('aria-label'))).toEqual(['design draft', 'design 01', 'design 02', 'design 03']);
});
it('preserves filtered-out designs when reordering with the keyboard', async () => {
  render(<FlashbookManager />);
  const first = await screen.findByRole('article', { name: 'design 01' });
  await userEvent.selectOptions(screen.getByLabelText('show'), 'published');
  fireEvent.keyDown(first, { key: 'ArrowDown', altKey: true });
  await waitFor(() => expect(mocks.reorder).toHaveBeenCalledWith('flashbook', ['b', 'hidden', 'a', 'c']));
});
it('keeps the previous order and reports a failed save', async () => {
  mocks.reorder.mockRejectedValue(new Error('save failed'));
  render(<FlashbookManager />);
  await dragFirstToLast();
  expect(await screen.findByRole('alert')).toHaveTextContent('save failed');
  expect(screen.getAllByRole('article').map(el => el.getAttribute('aria-label'))).toEqual(['design 01', 'design draft', 'design 02', 'design 03']);
});
it('ignores a drop that was not started on a design', async () => {
  render(<FlashbookManager />);
  fireEvent.drop(await screen.findByRole('article', { name: 'design 01' }));
  expect(mocks.reorder).not.toHaveBeenCalled();
});
it('does not delete a design when confirmation is canceled', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<FlashbookManager />);
  await userEvent.click(within(await screen.findByRole('article', { name: 'design 01' })).getByRole('button', { name: 'delete' }));
  expect(mocks.remove).not.toHaveBeenCalled();
});
it('deletes only the confirmed design and reloads the gallery', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<FlashbookManager />);
  const first = await screen.findByRole('article', { name: 'design 01' });
  mocks.load.mockResolvedValue(designs.slice(1));
  await userEvent.click(within(first).getByRole('button', { name: 'delete' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('delete design 01?'));
  await waitFor(() => expect(mocks.remove).toHaveBeenCalledExactlyOnceWith('a'));
  await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
  expect(mocks.load).toHaveBeenCalledTimes(2);
});
it('keeps the design and reports a failed deletion', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  mocks.remove.mockRejectedValue(new Error('delete failed'));
  render(<FlashbookManager />);
  await userEvent.click(within(await screen.findByRole('article', { name: 'design 01' })).getByRole('button', { name: 'delete' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('delete failed');
  expect(screen.getAllByRole('article')).toHaveLength(4);
});

import { useRef, useState } from 'react';
import { deleteDesign, loadDesigns, newDesign, reorder, replaceDesign, resolveAssets, setPublication } from './api';
import { uploadMedia } from './media';
import { useRemote } from './useRemote';
import { Feedback, LoadState, StatusControl, useAction } from './controls';
import { AssetPicker } from './AssetPicker';

export function moveDesignTo<T extends { id: string; status: string }>(items: T[], from: string, to: string, filter: string) {
  const visible = items.filter(item => filter === 'all' || item.status === filter);
  const source = visible.findIndex(item => item.id === from);
  const target = visible.findIndex(item => item.id === to);
  if (source < 0 || target < 0 || source === target) return items;
  const next = [...visible]; next.splice(target, 0, next.splice(source, 1)[0]);
  let index = 0;
  return items.map(item => filter === 'all' || item.status === filter ? next[index++] : item);
}

async function load() {
  const designs = await loadDesigns(); const assets = await resolveAssets(designs.map(d => d.asset));
  return designs.map((design, i) => ({ ...design, preview: assets[i].previews[0]?.src, originalUrl: assets[i].url }));
}
export function FlashbookManager() {
  const { data, error, reload, setData } = useRemote(load, 300000);
  const action = useAction();
  const [filter, setFilter] = useState('all');
  const [library, setLibrary] = useState<false | 'new' | string>(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const saving = useRef(false);
  async function move(from: string, to: string) {
    setDragged(null); setOver(null);
    if (!data || saving.current || action.busy) return;
    const next = moveDesignTo(data, from, to, filter);
    if (next === data) return;
    saving.current = true;
    await action.run(async () => { await reorder('flashbook', next.map(d => d.id)); setData(next); reload(); });
    saving.current = false;
  }
  async function remove(id: string, number: string) {
    if (saving.current || action.busy || !window.confirm(`delete design ${number}? this cannot be undone. the original file stays in your media library.`)) return;
    saving.current = true;
    await action.run(async () => { await deleteDesign(id); setData(current => current?.filter(design => design.id !== id) ?? null); reload(); });
    saving.current = false;
  }
  const published = data?.filter(d => d.status === 'published') ?? [];
  async function upload(file: File, replaceId?: string) {
    await action.run(async () => {
      const asset = await uploadMedia(file, true);
      if (replaceId) await replaceDesign(replaceId, asset.id);
      else await newDesign(asset.id, Math.max(0, ...(data ?? []).map(d => d.sort_order)) + 1);
      reload();
    });
  }
  return <section aria-label="manage flashbook">
    <div className="admin-toolbar"><label className="admin-button admin-upload">{action.busy ? 'uploading…' : 'add design'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={action.busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} /></label>
      <button className="admin-button" disabled={action.busy} onClick={() => setLibrary('new')}>choose from library</button>
      <label className="admin-inline-label">show<select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">all</option><option value="published">published</option><option value="draft">drafts / hidden</option><option value="archived">archived</option></select></label></div>
    <Feedback error={action.error} notice={action.notice} />
    {error || !data ? <LoadState error={error} reload={reload} /> : <>
      <p className="admin-hint">drag a preview onto another design to change its position. numbers follow the published order. keyboard: focus a design and use alt + arrow keys.</p>
      <div className="admin-design-grid">{data.filter(d => filter === 'all' || d.status === filter).map(d => {
        const number = published.findIndex(p => p.id === d.id);
        return <article className={`admin-design admin-design--sortable${dragged === d.id ? ' is-dragging' : ''}${over === d.id && dragged !== d.id ? ' is-drop-target' : ''}`} key={d.id} tabIndex={0} draggable={!action.busy} aria-busy={action.busy} aria-label={`design ${number >= 0 ? String(number + 1).padStart(2, '0') : 'draft'}`}
          onDragStart={event => {
            if ((event.target as Element).closest('button,input,select,a,label') || action.busy) { event.preventDefault(); return; }
            setDragged(d.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', d.id);
          }}
          onDragOver={event => { if (dragged && !action.busy) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(d.id); } }}
          onDrop={event => { event.preventDefault(); if (dragged) void move(dragged, d.id); }}
          onDragEnd={() => { setDragged(null); setOver(null); }}
          onKeyDown={event => {
            if (event.target !== event.currentTarget || !event.altKey || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            const visible = data.filter(item => filter === 'all' || item.status === filter);
            const target = visible[visible.indexOf(d) + (['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1)];
            if (target) void move(d.id, target.id);
          }}>
          <img draggable={false} loading="lazy" src={d.preview} alt="design preview" />
          <div className="admin-design__title">{number >= 0 ? String(number + 1).padStart(2, '0') : d.status}</div>
          <a className="admin-button" href={d.originalUrl} target="_blank" rel="noopener noreferrer">open original ↗</a>
          <StatusControl status={d.status} disabled={action.busy} onChange={status => void action.run(async () => { await setPublication('flash_designs', d.id, status); reload(); })} />
          <div className="admin-actions"><button type="button" className="admin-button admin-design-delete" disabled={action.busy} onClick={() => void remove(d.id, number >= 0 ? String(number + 1).padStart(2, '0') : d.status)}>delete</button>
            <label className="admin-button admin-upload">replace image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={action.busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file, d.id); }} /></label>
            <button className="admin-button" disabled={action.busy} onClick={() => setLibrary(d.id)}>choose image</button>
          </div>
        </article>;
      })}</div>
      {!data.length && <p className="admin-hint">no designs yet.</p>}
    </>}
    {library && <AssetPicker imagesOnly onClose={() => setLibrary(false)} onSelect={asset => {
      const target = library; setLibrary(false); void action.run(async () => {
        if (target === 'new') await newDesign(asset.id, Math.max(0, ...(data ?? []).map(d => d.sort_order)) + 1);
        else await replaceDesign(target, asset.id); reload();
      });
    }} />}
  </section>;
}

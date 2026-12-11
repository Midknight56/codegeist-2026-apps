import { useEffect, useState } from 'react';
import { checkPhoto, fitSize, PHOTO_MAX_CHARS, photoPieces, setPhoto, type Picture } from '@cg/engine-loan-home';
import { call } from './backend';
import type { Ctx } from './ctx';

const cache = new Map<string, Promise<string>>();

/** The photo as a local address: its bytes come from app storage, then become a blob in this window. */
function addressOf(id: string): Promise<string> {
  let p = cache.get(id);
  if (!p) {
    p = call<{ data: string | null }>('getPicture', { id }).then((r) => {
      if (!r?.data) throw new Error('missing');
      const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
      return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

export function StoredImage({ id, label }: { id: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    setSrc(null); setFailed(false);
    addressOf(id).then((u) => { if (on) setSrc(u); }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [id]);
  if (failed) return <div className="nopic">Could not show this picture</div>;
  return src ? <img className="photo" src={src} alt={label} draggable={false} /> : null;
}

/** The bytes of a stored photo as a data address, for a file made in this window. */
export const photoData = (id: string): Promise<string | null> => call<{ data: string | null }>('getPicture', { id }).then((r) => (r?.data ? `data:image/jpeg;base64,${r.data}` : null)).catch(() => null);

/** A phone photo is often many megabytes. It is scaled down in this window until it fits in app storage. */
async function shrink(file: File): Promise<{ data: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  for (const [side, quality] of [[2400, 0.9], [2400, 0.82], [2000, 0.8], [1600, 0.8], [1280, 0.75], [1024, 0.7]]) {
    const size = fitSize(bitmap.width, bitmap.height, side);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, size.width, size.height);
    const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if (data.length <= PHOTO_MAX_CHARS) return { data, ...size };
  }
  throw new Error('too large');
}

export function AddPhoto({ ctx, number, role, view = 'Front' }: { ctx: Ctx; number: string; role: Picture['role']; view?: string }) {
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // a picture with marks stays, so there is nothing to offer
  if (!ctx.state.viewer.owner || !setPhoto(ctx.loan, number, role, { id: 'up-none', width: 1, height: 1 }, view).ok) return null;

  async function take(file: File | undefined) {
    if (!file) return;
    setProblem(''); setBusy(true);
    try {
      const small = await shrink(file);
      const photo = { id: `up-${crypto.randomUUID()}`, rights, ...small };
      const wrong = checkPhoto(photo);
      if (wrong) setProblem(wrong);
      else {
        const pieces = photoPieces(photo.data);
        if (pieces.length > 1) for (const [index, data] of pieces.entries()) await call('savePicturePart', { id: photo.id, index, data });
        await ctx.send('savePicture', { number, role, view, ...photo, ...(pieces.length > 1 ? { data: undefined, parts: pieces.length } : {}) });
      }
    } catch {
      setProblem('This file could not be read as a picture');
    }
    setBusy(false);
  }

  return (
    <div className="row addphoto">
      <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />I may use this picture</label>
      <label>{role === 'departure' ? 'Your photo before it left' : 'Your photo on return'}{view === 'Front' ? '' : `, ${view}`} <input type="file" accept="image/*" disabled={!rights || busy} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {busy && <span className="muted">Saving</span>}
      {problem && <span className="errline">{problem}.</span>}
    </div>
  );
}

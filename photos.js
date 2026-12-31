// Images: upload by button, drag or paste; one main photo; gallery with captions; full-size viewer.
// Each record keeps photos: [{id, cap}] and main: id. The files live in the artifact's asset store.
{
const { useState, useEffect, useRef } = React, html = htm.bind(React.createElement);
let assets, ready;
const store = () => ready ||= (async () => { try { assets = await window.claude?.use?.('assets') || null; } catch { assets = null; } return assets; })();
const src = id => '/_blob/' + encodeURIComponent(id);
const mainOf = p => (p?.photos || []).find(x => x.id === p.main) || p?.photos?.[0] || null;
const initials = n => (n || '?').replace(/^The /, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();

// Shrinks big pictures before upload. This also drops hidden data such as a photo's location.
const prepare = async f => {
  if (f.type === 'image/gif') return f;
  const url = URL.createObjectURL(f), im = new Image();
  try { im.src = url; await im.decode(); } catch { throw { message: `${f.name || 'That file'} isn’t an image this browser can open. Try a JPEG or PNG.` }; } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
  const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const x = c.getContext('2d'), png = f.type === 'image/png' && f.size < 1.5e6;
  if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(im, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no({ message: 'That image could not be prepared.' }), png ? 'image/png' : 'image/jpeg', .88));
};
const why = e => ({ quota_or_state: 'Image storage is full. Clear unused images on the Full script page.', too_large: 'That image is too large.', rate_limited: 'Too many uploads at once. Wait a moment and try again.', upstream_auth: 'Reload the page and sign in again to upload.' }[e?.code] || e?.message || 'The upload didn’t work. Try again.');

const Thumb = ({ p, kind = '' }) => { const [bad, setBad] = useState(''), m = mainOf(p); return m && bad !== m.id ? html`<img className=${'thumb ' + kind} src=${src(m.id)} alt="" loading="lazy" draggable=${false} onError=${() => setBad(m.id)} />` : html`<span className=${'thumb none ' + kind} aria-hidden="true">${initials(p?.name)}</span>`; };

const usePhotos = (S, col, id, say) => {
  const [can, setCan] = useState(null), [busy, setBusy] = useState(0);
  useEffect(() => { let on = 1; store().then(a => on && setCan(!!a)); return () => { on = 0; }; }, []);
  const now = () => S.get().data[col][id];
  const add = async list => {
    const files = [...list].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|gif|webp)$/i.test(f.name || ''));
    if (!files.length) return say('Choose an image file, or copy an image and paste it here');
    if (!await store()) return say('Images can’t be uploaded in this view');
    setBusy(n => n + files.length);
    for (const f of files) {
      try { const b = await prepare(f), r = await assets.upload(b, { type: b.type }), p = now(); if (p) S.batch([{ col, id, patch: { photos: [...(p.photos || []), { id: r.id, cap: '' }], main: mainOf(p)?.id || r.id } }]); }
      catch (e) { say(why(e)); }
      setBusy(n => n - 1);
    }
  };
  useEffect(() => { const f = e => { const fs = [...(e.clipboardData?.files || [])].filter(x => x.type.startsWith('image/')); if (fs.length) { e.preventDefault(); add(fs.slice(0, 1)); } }; addEventListener('paste', f); return () => removeEventListener('paste', f); }, [col, id]);
  return { can, busy, add,
    main: x => S.batch([{ col, id, patch: { main: x } }]),
    caption: (x, cap) => S.edit(col, id, { photos: now().photos.map(y => y.id === x ? { ...y, cap } : y) }),
    remove: x => { const p = now(), rest = p.photos.filter(y => y.id !== x); S.batch([{ col, id, patch: { photos: rest, main: mainOf(p)?.id === x ? rest[0]?.id || '' : p.main || '' } }]); say('Image removed', true); } };
};
const Choose = ({ ph, id, children, cls = '' }) => { const r = useRef(); return html`<${React.Fragment}><button type="button" className=${cls} disabled=${ph.can === false || ph.busy > 0} onClick=${() => r.current.click()}>${ph.busy ? 'Uploading…' : children}</button><input ref=${r} id=${id} type="file" accept="image/*" multiple hidden aria-label="Choose images" onChange=${e => { const f = [...e.target.files]; e.target.value = ''; ph.add(f); }} /></${React.Fragment}>`; };

const Hero = ({ p, ph, col, open }) => { const m = mainOf(p); return html`<div className=${'hero ' + col}>${m ? html`<button className="pic" aria-label="Open main photo" onClick=${() => open(m.id)}><img src=${src(m.id)} alt=${m.cap || p.name} /></button>` : html`<div className="pic none" aria-hidden="true">${initials(p.name)}</div>`}<${Choose} ph=${ph} id="hero-file">${m ? 'Add photos' : 'Add main photo'}</${Choose}></div>`; };

const Gallery = ({ p, ph, open }) => {
  const [over, setOver] = useState(false), list = p.photos || [], m = mainOf(p);
  const drop = e => { e.preventDefault(); setOver(false); ph.add(e.dataTransfer.files); };
  return html`<section className=${'gallery' + (over ? ' over' : '')} onDragOver=${e => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)} onDrop=${drop}>
    <div className="acthead"><h2>Gallery</h2><span>${list.length ? list.length + (list.length === 1 ? ' image' : ' images') : ''}</span><${Choose} ph=${ph} id="gal-file">Add images</${Choose}></div>
    <p className="sm">${ph.can === false ? 'Images can’t be uploaded in this view.' : 'Drop images here, or copy one from anywhere and paste it on this page.'}</p>
    <div className="shots">${list.map(x => html`<figure key=${x.id}><button className="pic" aria-label=${'Open ' + (x.cap || 'image')} onClick=${() => open(x.id)}><img src=${src(x.id)} alt=${x.cap || ''} loading="lazy" /></button><figcaption>${m?.id === x.id ? html`<b>Main photo</b>` : html`<button className="quiet" onClick=${() => ph.main(x.id)}>Make main</button>`}${x.cap && html`<span className="sm">${x.cap}</span>`}</figcaption></figure>`)}</div></section>`;
};
const Viewer = ({ p, ph, at, open }) => {
  const list = p.photos || [], i = list.findIndex(x => x.id === at), x = list[i], step = d => open(list[(i + d + list.length) % list.length].id), box = useRef();
  useEffect(() => { box.current?.focus(); const f = e => { if (e.key === 'Escape') open(null); if (e.target.tagName !== 'INPUT' && list.length > 1) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [at, list.length]);
  if (!x) return null;
  return html`<div className="modal viewer" role="dialog" aria-modal="true" aria-label="Image" onClick=${e => e.target === e.currentTarget && open(null)}><div ref=${box} tabIndex="-1"><img src=${src(x.id)} alt=${x.cap || p.name || ''} /><input id="cap" aria-label="Caption" placeholder="Caption, source or credit" value=${x.cap || ''} onChange=${e => ph.caption(x.id, e.target.value)} />
    <div className="chips">${list.length > 1 && html`<button onClick=${() => step(-1)}>Previous</button><button onClick=${() => step(1)}>Next</button>`}<button disabled=${mainOf(p)?.id === x.id} onClick=${() => ph.main(x.id)}>${mainOf(p)?.id === x.id ? 'Main photo' : 'Make main'}</button><button className="danger" onClick=${() => { ph.remove(x.id); open(null); }}>Remove</button><button className="main" onClick=${() => open(null)}>Close</button></div></div></div>`;
};
// Files no record uses any more. Removing an image only unlinks it, so Undo keeps working until this is run.
const Unused = ({ D, films, ask, say }) => {
  const run = async () => { const a = await store(); if (!a) return say('Images can’t be managed in this view');
    try { const used = await films.imagesInUse(); ['people', 'places', 'notes', 'scenes'].flatMap(c => Object.values(D[c]).flatMap(p => (p.photos || []).map(x => x.id))).forEach(x => used.add(x)); const { assets: all } = await a.list(), gone = all.filter(x => !used.has(x.id) && x.contentType.startsWith('image/'));
      if (!gone.length) return say('No unused images');
      ask(`Permanently delete ${gone.length} unused ${gone.length === 1 ? 'image' : 'images'}? Older backups that refer to them will lose those pictures.`, 'Delete', async () => { let n = 0; for (const x of gone) { try { await a.delete(x.id); n++; } catch { break; } } say(`${n} deleted`); });
    } catch (e) { say(why(e)); } };
  return html`<button onClick=${run}>Clear unused images</button>`;
};
window.Photos = { Thumb, usePhotos, Hero, Gallery, Viewer, Unused, mainOf, src };
}

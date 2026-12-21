// The dialog that sends a link. Phones share it with a photo, computers copy both.
import { el, icon, toast, copyText } from './util.js';

export const slug = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'naramek';

// The clipboard only takes PNG.
async function toPng(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = el('canvas', { width: bitmap.width, height: bitmap.height });
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

async function copyPhoto(blob) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]);
    toast('Fotka je zkopírovaná. Vlož ji do WhatsAppu a přidej k ní zprávu.', 4000);
  } catch (err) {
    console.warn(err);
    toast('Kopírování fotky se nepovedlo. Zkus to znovu, nebo pošli jen odkaz.', 4000);
  }
}

const copy = async (text, done) => toast((await copyText(text)) ? done : 'Kopírování se nepovedlo.');

// title and about head the dialog, name is for the photo and the share sheet, text goes with the
// link. makePhoto resolves to a JPEG, or to null when there is none.
export function openShare({ title, about, name, text, link, makePhoto }) {
  const message = `${text}\n\n${link}`;
  const fileName = `${slug(name)}.jpg`;
  const canShareFiles = !!navigator.canShare?.({ files: [new File([''], fileName, { type: 'image/jpeg' })] });
  const send = async (data) => {
    try {
      await navigator.share(data);
      dialog.close();
    } catch (err) {
      if (err.name !== 'AbortError') toast('Sdílení se nepovedlo, použij tlačítko Jen odkaz.');
    }
  };
  // On a computer the photo travels through the clipboard, for example into WhatsApp Web.
  const photoButton = navigator.maxTouchPoints === 0 && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined'
    ? el('button', { class: 'btn', disabled: true }, 'Připravuju fotku…')
    : null;
  let main;
  if (canShareFiles) main = el('button', { class: 'btn primary', disabled: true }, 'Připravuju fotku…');
  else if (navigator.share) main = el('button', { class: 'btn primary', onclick: () => send({ title: name, text, url: link }) }, icon('send'), 'Sdílet');
  else main = el('button', { class: 'btn primary', onclick: () => copy(message, 'Zpráva je zkopírovaná, stačí ji vložit.') }, 'Kopírovat zprávu');
  const dialog = el('dialog', {},
    el('h2', {}, title),
    el('p', {}, about),
    el('p', { class: 'hint' }, 'WhatsApp ukazuje u odkazu vždy stejný obrázek. Aby byl náramek vidět rovnou ve zprávě, přilož fotku.'),
    el('textarea', { class: 'input share-text', readonly: true, 'aria-label': 'Text zprávy' }, message),
    el('div', { class: 'dialog-actions' },
      el('button', { class: 'btn', onclick: () => dialog.close() }, 'Zavřít'),
      el('button', { class: 'btn', onclick: () => copy(link, 'Odkaz je zkopírovaný.') }, icon('link'), 'Jen odkaz'),
      photoButton,
      main,
    ),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  if (!canShareFiles && !photoButton) return;
  // The share sheet and the clipboard need a fresh tap, so the photo is made before that tap.
  // Let the dialog paint first, because rendering the photo blocks for a moment.
  setTimeout(async () => {
    const blob = await makePhoto().catch(() => null);
    if (photoButton) {
      photoButton.disabled = !blob;
      photoButton.replaceChildren(icon('photo'), blob ? 'Kopírovat fotku' : 'Fotka se nepovedla');
      photoButton.onclick = () => copyPhoto(blob);
    }
    if (!canShareFiles) return;
    main.disabled = false;
    main.replaceChildren(icon('send'), blob ? 'Sdílet s fotkou' : 'Sdílet');
    const files = blob ? [new File([blob], fileName, { type: 'image/jpeg' })] : undefined;
    main.onclick = () => send({ title: name, text: message, files });
  }, 60);
}

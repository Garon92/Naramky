// Questions that more than one page asks.
import { el } from './util.js';

// A modal that closes itself up when it is done. Resolves to the value of the pressed button,
// or to null when it was closed without choosing.
function ask(title, text, buttons) {
  return new Promise((resolve) => {
    let answer = null;
    const dialog = el('dialog', {},
      el('h2', {}, title),
      el('p', {}, text),
      el('div', { class: 'dialog-actions' }, buttons.map(([label, value, cls = 'btn']) => el('button', {
        class: cls,
        onclick: () => {
          answer = value;
          dialog.close();
        },
      }, label))),
    );
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// Changes to a design that is already saved could be a fix or a new variant, so ask.
// Resolves to 'new', 'overwrite', or null to leave everything as it is.
export const askHowToSave = (name) => ask('Uložit změny',
  `Chceš přepsat návrh „${name}“, nebo zachovat původní verzi a uložit změny zvlášť?`,
  [['Zrušit', null], ['Přepsat', 'overwrite'], ['Uložit jako nový', 'new', 'btn primary']]);

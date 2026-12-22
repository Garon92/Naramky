// Ready-made patterns, and the designs saved in this browser.
import { PATTERNS, COLLECTIONS, patternById } from '../core/presets.js';
import { patternKeywords, searchMatcher } from '../core/search.js';
import { decodeDesign } from '../core/design.js';
import { VARIANT_LIMIT } from '../core/link.js';
import { colorDots, el, icon, plural, toast, copyText } from './util.js';
import { thumbImage, forgetThumb } from './thumbs.js';
import {
  store, savedList, deleteSaved, deleteAllSaved, duplicateSaved, linkFromData, savedCode, variantsHash, NO_LINK,
  draftList, draftTarget, openDraft, saveDraft, deleteDraft, DRAFT_NOTE, DRAFT_LIMIT,
} from './store.js';
import { askHowToSave } from './dialogs.js';

const filters = [{ id: '', label: 'Vše' }, ...COLLECTIONS];
const countLabel = (n) => `${n} ${plural(n, 'vzor', 'vzory', 'vzorů')}`;
// The author's other projects. Not in the editor, a tap there would leave a design half done.
const moreFromAuthor = () => el('p', { class: 'hint more-from-author' },
  'Od stejného autora: ', el('a', { href: 'https://garon.cz/' }, 'další weby a hry na garon.cz'));
let collection = '';
let query = '';

export function renderGallery(root, { openDesign }) {
  const search = el('input', {
    type: 'search', placeholder: 'Hledat vzor nebo techniku', 'aria-label': 'Hledat vzor nebo techniku',
    value: query, oninput: () => { query = search.value; draw(); },
  });
  const clear = el('button', { 'aria-label': 'Vymazat hledání', onclick: () => {
    query = search.value = '';
    search.focus();
    draw();
  } }, icon('x'));
  const tabs = el('div', { class: 'coll-tabs', role: 'group', 'aria-label': 'Technika' });
  const select = el('select', { class: 'input', 'aria-label': 'Technika', onchange: () => {
    collection = select.value;
    draw();
  } });
  for (const c of filters) {
    tabs.append(el('button', { onclick: () => { collection = c.id; draw(); } }, c.label, el('small')));
    select.append(el('option', { value: c.id }));
  }
  const summary = el('p', { class: 'gallery-summary', role: 'status' });
  const starts = COLLECTIONS.filter((c) => c.blank).map((c) => {
    const pattern = patternById(c.blank);
    const button = el('button', { class: 'btn small start-blank', onclick: () => openDesign(pattern.make()) }, icon('plus'), pattern.name);
    return { id: c.id, button };
  });
  const blank = el('div', { class: 'gallery-blank' }, starts.map((s) => s.button));
  const empty = el('div', { class: 'empty' });

  // Keep the cards and their lazy 3D thumbnails when filters change.
  const groups = COLLECTIONS.flatMap((c) => c.groups.map((name) => {
    const cards = PATTERNS.filter((p) => !p.hidden && p.group === name).map((p) => {
      const design = p.make();
      const n = p.colorways.length;
      const card = el('button', { class: 'card', onclick: () => openDesign(p.make()) },
        thumbImage(p.id, () => p.make()),
        el('span', { class: n > 1 ? 'meta has-ways' : 'meta' },
          el('b', {}, p.name),
          n > 1 ? el('small', {}, `${n} ${plural(n, 'barevná kombinace', 'barevné kombinace', 'barevných kombinací')}`) : null,
          colorDots(design)));
      return { card, keywords: patternKeywords(p, c, design) };
    });
    const count = el('small');
    const section = el('section', {},
      el('h2', { class: 'group-title' }, name, count),
      el('div', { class: 'grid' }, cards.map((item) => item.card)));
    return { id: c.id, section, count, cards };
  }));

  function draw() {
    const match = searchMatcher(query);
    const counts = Object.fromEntries(filters.map((c) => [c.id, 0]));
    for (const group of groups) {
      let n = 0;
      for (const { card, keywords } of group.cards) {
        card.hidden = !match(keywords);
        if (!card.hidden) n++;
      }
      group.section.hidden = !n || (!!collection && group.id !== collection);
      group.count.textContent = countLabel(n);
      counts[group.id] += n;
      counts[''] += n;
    }
    filters.forEach((c, i) => {
      const button = tabs.children[i];
      button.classList.toggle('on', collection === c.id);
      button.setAttribute('aria-pressed', String(collection === c.id));
      button.lastChild.textContent = String(counts[c.id]);
      select.options[i].textContent = `${c.id ? c.label : 'Všechny techniky'} (${counts[c.id]})`;
    });
    select.value = collection;
    clear.hidden = !query;
    const meta = filters.find((c) => c.id === collection);
    const total = counts[collection];
    summary.textContent = query.trim() ? countLabel(total) : meta.hint || '';
    for (const { id, button } of starts) button.hidden = !!collection && id !== collection;
    blank.hidden = !!query.trim() || (!!collection && !meta.blank);
    empty.hidden = total > 0;
    if (!total) {
      empty.replaceChildren(
        el('h2', {}, 'Žádný vzor neodpovídá'),
        el('p', {}, counts[''] ? 'V jiných technikách jsme našli shodu.' : 'Zkus kratší název nebo jinou techniku.'),
        el('button', { class: 'btn', onclick: () => {
          collection = '';
          if (!counts['']) query = search.value = '';
          draw();
        } }, counts[''] ? 'Hledat ve všech technikách' : 'Zobrazit všechny vzory'));
    }
  }

  root.replaceChildren(el('div', { class: 'page gallery' },
    el('header', { class: 'page-head' },
      el('div', {},
        el('h1', {}, 'Vzory'),
        el('p', {}, 'Vyber si vzor a uprav barvy i délku náramku.'),
      ),
      el('div', { class: 'gallery-search' }, icon('search'), search, clear),
    ),
    tabs, el('div', { class: 'gallery-select' }, select, icon('right')),
    el('div', { class: 'gallery-info' }, summary, blank),
    empty, groups.map((group) => group.section),
    el('p', { class: 'hint gallery-credit' },
      'Barvy korálků: ', el('a', { href: 'https://makebead.com', rel: 'noopener', target: '_blank' }, 'craft-color-codes od MakeBead'), ', CC BY 4.0. Čísla pro ostatní druhy korálků: ', el('a', { href: 'https://www.miyuki-beads.co.jp/english/seedbeads/dbseed.html', rel: 'noopener', target: '_blank' }, 'tabulky výrobce'), '. Odstíny na obrazovce jsou přibližné. Miyuki a Delica jsou značky MIYUKI Co., Ltd., tenhle web s nimi nijak nesouvisí.'),
    moreFromAuthor(),
  ));
  draw();
}

export function renderMine(root, { openDesign }) {
  const card = (item, keyBase, note, open, actions, cls = 'card', badge = null) => {
    let design;
    try {
      design = decodeDesign(item.data);
    } catch {
      return null; // saved by an older version
    }
    return el('div', { class: cls },
      el('button', { class: 'card-open', onclick: open, 'aria-label': `Otevřít ${item.name}` },
        thumbImage(`${keyBase}:${item.id}:${item.at}`, () => decodeDesign(item.data)),
        badge,
        el('span', { class: 'meta' }, el('span', {}, el('b', {}, item.name), el('small', {}, note)), colorDots(design))),
      el('div', { class: 'card-actions' }, actions));
  };
  const day = (item) => new Date(item.at).toLocaleDateString('cs-CZ');
  const compare = (items) => {
    const codes = items.map(savedCode);
    if (codes.every(Boolean)) location.hash = variantsHash(codes);
    else toast(NO_LINK);
  };
  const draw = () => {
    const list = savedList();
    const drafts = draftList();

    // Choosing what to compare turns the cards into choices, numbered in the order of picking.
    let picked = null;
    const setPicked = (items) => {
      picked = items;
      page.classList.toggle('picking', !!picked);
      bar.hidden = !picked;
      status.textContent = !picked?.length ? 'Klepni na návrhy, které chceš porovnat.'
        : picked.length === VARIANT_LIMIT ? `Vybrané ${VARIANT_LIMIT}, víc jich najednou porovnat nejde.`
          : `Vybráno: ${picked.length}`;
      start.disabled = !picked || picked.length < 2;
      list.forEach((item, i) => {
        const at = picked ? picked.indexOf(item) : -1;
        badges[i].textContent = at >= 0 ? String(at + 1) : '';
        if (!saved[i]) return; // from an older version, so not on the page
        saved[i].classList.toggle('picked', at >= 0);
        const button = saved[i].querySelector('.card-open');
        if (picked) button.setAttribute('aria-pressed', String(at >= 0));
        else button.removeAttribute('aria-pressed');
      });
    };
    const pick = (item) => {
      if (picked.includes(item)) setPicked(picked.filter((x) => x !== item));
      else if (!savedCode(item)) toast(NO_LINK);
      else if (picked.length < VARIANT_LIMIT) setPicked([...picked, item]);
    };
    const badges = list.map(() => el('span', { class: 'variant-no' }));
    const status = el('b', { role: 'status' });
    const start = el('button', { class: 'btn primary', onclick: () => compare(picked) }, icon('compare'), 'Porovnat');
    const bar = el('div', { class: 'pick-bar', hidden: true }, status,
      el('button', { class: 'btn', onclick: () => setPicked(null) }, 'Zrušit'), start);

    const saved = list.map((item, i) => card(item, 'mine', day(item), () => (picked ? pick(item) : openDesign(decodeDesign(item.data), { savedId: item.id })), [
      el('button', { class: 'btn small', onclick: async () => {
        const link = linkFromData(item.data);
        if (!link) toast(NO_LINK);
        else toast((await copyText(link)) ? 'Odkaz je zkopírovaný.' : 'Kopírování se nepovedlo.');
      } }, icon('link'), 'Odkaz'),
      el('button', { class: 'btn small', title: 'Vytvoří kopii, kterou můžeš upravit zvlášť', onclick: () => {
        duplicateSaved(item.id);
        draw();
      } }, icon('copy'), 'Kopie'),
      el('button', { class: 'btn small ghost', 'aria-label': `Smazat ${item.name}`, onclick: () => {
        if (confirm(`Opravdu smazat návrh „${item.name}“?`)) {
          deleteSaved(item.id);
          forgetThumb(`mine:${item.id}:${item.at}`);
          draw();
        }
      } }, 'Smazat'),
    ], 'card', badges[i]));
    const unsaved = drafts.map((item) => card(item, 'draft', `Neuloženo, ${day(item)}`, () => {
      if (openDraft(item.id)) toast(DRAFT_NOTE, 4000);
      location.hash = '#/';
    }, [
      el('button', { class: 'btn small', onclick: async () => {
        const target = draftTarget(item.id);
        const answer = target ? await askHowToSave(target.name) : 'new';
        if (!answer) return;
        const name = saveDraft(item.id, { asNew: answer === 'new' });
        toast(name ? `Uloženo do Moje návrhy: ${name}` : 'Uložení se nepovedlo.');
        draw();
      } }, icon('save'), 'Uložit'),
      el('button', { class: 'btn small ghost', 'aria-label': `Zahodit ${item.name}`, onclick: () => {
        deleteDraft(item.id);
        forgetThumb(`draft:${item.id}:${item.at}`);
        draw();
      } }, 'Zahodit'),
    ], 'card draft'));
    const page = el('div', { class: 'page mine' },
      el('header', { class: 'page-head' },
        el('div', {}, el('h1', {}, 'Moje návrhy'), el('p', {}, 'Návrhy se ukládají jen v tomto prohlížeči. Na jiné zařízení je přeneseš odkazem.')),
        el('div', { class: 'page-actions' },
          list.length > 1 ? el('button', { class: 'btn', onclick: () => (list.length === 2 ? compare(list) : setPicked([])) },
            icon('compare'), 'Porovnat varianty') : null,
          store.design ? el('a', { class: 'btn', href: '#/' }, 'Zpět k návrhu') : null),
      ),
      list.length
        ? el('div', { class: 'grid' }, saved)
        : el('div', { class: 'empty' },
            icon('save'), el('h2', {}, 'Zatím tu nemáš žádné návrhy'),
            el('p', {}, 'Až v editoru zvolíš Uložit, najdeš tu svůj náramek.'),
            el('a', { class: 'btn primary', href: '#/vzory' }, icon('grid'), 'Vybrat vzor')),
      list.length > 1 ? el('p', { class: 'mine-clear' }, el('button', { class: 'linkish', onclick: () => {
        if (confirm(`Opravdu smazat všech ${list.length} uložených návrhů? Vrátit se to nedá.`)) {
          deleteAllSaved();
          draw();
        }
      } }, 'Smazat všechny uložené')) : null,
      drafts.length ? el('section', { class: 'drafts' },
        el('h2', { class: 'group-title' }, 'Rozpracované', el('small', {}, String(drafts.length))),
        el('p', { class: 'hint' }, `Tady najdeš posledních ${DRAFT_LIMIT} rozpracovaných návrhů. Starší se automaticky odstraní.`),
        el('div', { class: 'grid' }, unsaved)) : null,
      moreFromAuthor(),
      bar,
    );
    root.replaceChildren(page);
  };
  draw();
}

// The designer page. Simple first: tap a heart, pick a colour, send the link.
// Bead-by-bead painting, pattern settings and the sewing guide live underneath.
import { store, saveCurrent, savedTarget, shareLink, NO_LINK } from './store.js';
import { PhotoHost, VIEWS } from './photo.js';
import { ChartEditor } from './chart.js';
import { renderGuide } from './guide.js';
import { el, icon, beadSwatch, flatColor, colorTitle, displayCode, toast, copyText, saveFile, czNumber, plural, safeStorage } from './util.js';
import { Composer } from './composer.js';
import { PALETTE, FAMILIES, allBeads, extraBeads, czName, finishLabel, bead, codeOf, isMatte, lightToDark } from '../core/catalog.js';
import { TECHNIQUES, paintablePart, applyWrist, groupsOf, groupOfSlot, setGroupColor, applyColorway, setBeadSlot, extraSlotFor, pruneExtras, resetBead, removeExtraColor, EXTRA_GROUP } from '../core/design.js';
import { patternById } from '../core/presets.js';
import { searchBeads } from '../core/search.js';
import { bandSize, figuresOf } from '../techniques/peyote.js';
import { SHAPES } from '../core/shapes.js';
import { SURFACE_LIST } from '../engine/surfaces.js';
import { onThemeChange } from './theme.js';

const TAB_ICONS = { color: 'palette', shape: 'shapes', layout: 'layout', details: 'settings' };

function iconButton(name, label, onclick) {
  return el('button', { class: 'icon-button', 'aria-label': label, title: label, onclick }, icon(name));
}

const STAGE_SPLIT = 'naramky:stage-split';

// The clipboard only takes PNG.
async function toPng(blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = el('canvas', { width: bitmap.width, height: bitmap.height });
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

const METALS = [
  ['steel', 'Chirurgická ocel'], ['rose', 'Růžové zlato'], ['gold', 'Zlatá'], ['dark', 'Tmavá'], ['none', 'Bez spony'],
];
const STRAND_SHAPES = ['rocaille15', 'rocaille11', 'rocaille8', 'delica11', 'round3', 'round4', 'round6', 'cube3', 'cube4', 'bugle3', 'bugle6', 'bicone4', 'halftila'];
// Bright, friendly colours for the "surprise me" button.
const SURPRISE = ['royal', 'cobalt', 'sky', 'turq', 'aqua', 'green', 'lime', 'yellow', 'amber', 'orange', 'pink', 'hot', 'raspberry', 'purple', 'lilac', 'white'];

export class Designer {
  constructor(root) {
    this.root = root;
    this.tab = 'chart';
    this.mobile = matchMedia('(max-width: 960px)');
    this.editing = true;
    this.catalogOpen = false;
    this.family = 'blue';
    this.query = '';
    this.tapMode = 'select';
    this._build();
    this.unsub = store.subscribe((kind) => this._onChange(kind));
    this.unsubTheme = onThemeChange(() => {
      this.chart?.draw();
      if (this.tab === 'guide') this.redrawGuide?.();
    });
    this._onChange('load');
    this.breakpoint = () => this._renderLower('tab');
    this.mobile.addEventListener('change', this.breakpoint);
    this.shortcuts = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      if (e.target.closest('input, textarea, select, dialog') || this.composer.drawing) return;
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    };
    document.addEventListener('keydown', this.shortcuts);
  }

  destroy() {
    this.unsub();
    this.unsubTheme();
    document.removeEventListener('keydown', this.shortcuts);
    this.mobile.removeEventListener('change', this.breakpoint);
    clearTimeout(this.paintTimer);
    this.composer.drawing?.editor.destroy();
    this.photo.destroy();
    this.actions.replaceChildren();
    this.chart?.destroy();
  }

  _build() {
    this.titleBox = el('div', { class: 'design-title' });
    this.viewBar = el('div', { class: 'glass view-bar', role: 'group', 'aria-label': 'Pohled' });
    this.surfaceSelect = el('label', { class: 'glass surface-select' });
    this.tapBar = el('div', { class: 'glass tap-mode', role: 'group', 'aria-label': 'Co udělá klepnutí na náhled' });
    this.undoBar = el('div', { class: 'undo-bar', role: 'group', 'aria-label': 'Historie změn' },
      iconButton('undo', 'Zpět (Ctrl+Z)', () => store.undo()),
      iconButton('redo', 'Znovu (Ctrl+Shift+Z)', () => store.redo()),
    );
    this.actions = document.getElementById('design-actions');
    this.saveButton = el('button', { class: 'btn save', onclick: () => this._save() });
    this.actions.replaceChildren(this.undoBar, this.saveButton,
      el('button', { class: 'btn primary share', 'aria-label': 'Sdílet návrh', onclick: () => this._share() }, icon('share'), el('span', {}, 'Sdílet')));
    this.expand = iconButton('expand', 'Zvětšit náhled', () => this._expandPreview());
    this.stageWrap = el('section', { class: 'stage-wrap', 'aria-label': 'Náhled náramku' },
      el('div', { class: 'stage-bar top-bar' }, this.titleBox,
        el('div', { class: 'stage-tools' }, this.tapBar, el('div', { class: 'glass photo-tools' },
          iconButton('photo', 'Stáhnout fotku', () => this._downloadPhoto()), this.expand))),
      el('div', { class: 'stage-bar bottom-bar' }, this.viewBar,
        el('div', { class: 'stage-tools' }, this.surfaceSelect,
          el('div', { class: 'glass zoom-bar' },
            iconButton('minus', 'Oddálit náhled', () => this.photo.zoomBy(0.8)),
            iconButton('reset', 'Obnovit pohled', () => this.photo.setView(this.photo.view)),
            iconButton('plus', 'Přiblížit náhled', () => this.photo.zoomBy(1.25))))),
    );
    this.side = el('aside', { class: 'side', 'aria-label': 'Úpravy náramku' });
    this.lower = el('section', { class: 'lower' });
    this.layout = el('div', { class: 'designer' }, this.stageWrap, this.side, this.lower);
    this.layout.append(this._stageResizer(this.layout));
    this.root.replaceChildren(this.layout);

    this.slotsBox = el('div', { class: 'slots', role: 'radiogroup', 'aria-label': 'Co barvím' });
    this.memberBox = el('div', { class: 'members', role: 'group', 'aria-label': 'Všechny najednou nebo každý zvlášť' });
    this.waysBox = el('div');
    this.hintEl = el('p', { class: 'paint-hint hint' });
    this.colorHead = el('div', { class: 'color-head' });
    this.paletteBox = el('div', { class: 'palette' });
    this.catalogGrid = el('div', { class: 'palette catalog-grid', hidden: true });
    this.tip = el('div', { class: 'swatch-tip' });
    this.labelBox = el('div', { style: { marginTop: '12px' } });
    this.formBox = el('div', { style: { display: 'grid', gap: '10px' } });
    this.composer = new Composer({
      selectSlot: (slot) => this._selectTile(slot),
      openTab: (id) => this._openSideTab(id),
    });
    this.sideTab = 'color';
    this.sideTabs = el('div', { class: 'subtabs side-tabs', role: 'tablist', 'aria-label': 'Nástroje pro úpravy' });
    this.colorPanel = el('div', { class: 'side-panel colors' },
      el('section', {},
        el('div', { class: 'section-title' }, el('h2', {}, 'Co obarvit'), el('button', { class: 'surprise', title: 'Náhodné barvy', onclick: () => this._surprise() }, icon('dice'), 'Překvap mě')),
        this.slotsBox,
        this.memberBox,
        this.hintEl,
        this.colorHead,
        this.paletteBox,
        this.catalogGrid,
        this.labelBox,
      ),
      this.waysBox,
    );
    this.detailsPanel = el('div', { class: 'side-panel' },
      this.formBox,
    );
    this.side.append(
      this.composer.bar,
      this.sideTabs,
      this.colorPanel,
      this.composer.shapes,
      this.composer.layout,
      this.detailsPanel,
    );

    this.photo = new PhotoHost(this.stageWrap, { onTapBead: (b) => this._onTapBead(b) });
    this.photo.ready.then(() => {
      if (this.photo.destroyed) return;
      if (!this.photo.stage) {
        this.titleBox.after(el('small', { class: 'glass flat-note', title: 'Prohlížeč nepodporuje 3D náhled' }, '2D'));
      }
      this.photo.show(store.design, { reframe: true });
    });

    this.subtabs = el('div', { class: 'subtabs', role: 'tablist', 'aria-label': 'Práce s návrhem' });
    this.tabChart = el('div', { class: 'tab-panel' });
    this.tabGuide = el('div', { class: 'tab-panel' });
    this.lower.append(this.subtabs, this.tabChart, this.tabGuide);
    this._buildPalette();
    this._renderCatalog();
  }

  _expandPreview() {
    const dialog = el('dialog', { class: 'stage-dialog', 'aria-label': 'Zvětšený náhled' }, this.stageWrap);
    const close = iconButton('shrink', 'Zavřít zvětšený náhled', () => dialog.close());
    this.expand.replaceWith(close);
    this.layout.append(dialog);
    dialog.addEventListener('close', () => {
      this.layout.prepend(this.stageWrap);
      dialog.remove();
      close.replaceWith(this.expand);
      this.expand.focus({ preventScroll: true });
    });
    dialog.showModal();
    close.focus();
  }

  _onChange(kind) {
    const d = store.design;
    if (!d) return;
    this._renderTitle();
    this._renderSaveState();
    if (kind === 'text') {
      if (this.tab === 'guide') this._renderLower(kind);
      return;
    }
    this._renderUndo();
    if (kind === 'load' && this.composer.figurePart && !this.composer.ids.length) this.sideTab = 'shape';
    if (kind === 'load' || kind === 'undo') {
      this.lastSelected = null;
      this._renderForm();
      this._renderBars();
    }
    this._renderSideTabs();
    this.composer.render(kind);
    this._renderSlots();
    this._renderPalette();
    if (kind === 'meta') {
      this.chart?.refreshToolbar();
      this.chart?.draw();
      return;
    }
    this._renderColorways();
    this._renderLower(kind);
    this.photo.show(d, { reframe: kind === 'load' || kind === 'geometry' });
  }

  // Says plainly whether what is on screen is what is in Moje návrhy.
  _renderSaveState() {
    const saved = !!store.savedId && !store.isDirty();
    this.saveButton.replaceChildren(icon(saved ? 'check' : 'save'), el('span', {}, saved ? 'Uloženo' : 'Uložit'));
    this.saveButton.setAttribute('aria-label', saved ? 'Uloženo' : 'Uložit');
    this.saveButton.title = saved ? 'Tenhle návrh je uložený v Moje návrhy' : 'Uloží návrh do Moje návrhy';
  }

  _renderSideTabs() {
    const tabs = [['color', 'Barvy']];
    if (this.composer.figurePart) tabs.push(['shape', 'Tvary']);
    if (this.composer.part) tabs.push(['layout', 'Rozložení']);
    tabs.push(['details', 'Detaily']);
    if (!tabs.some(([id]) => id === this.sideTab)) this.sideTab = 'color';
    this.sideTabs.replaceChildren(...tabs.map(([id, label]) => el('button', {
      class: this.sideTab === id ? 'on' : '', role: 'tab', 'aria-selected': String(this.sideTab === id),
      onclick: () => this._openSideTab(id),
    }, icon(TAB_ICONS[id]), label)));
    this.colorPanel.hidden = this.sideTab !== 'color';
    this.composer.shapes.hidden = this.sideTab !== 'shape';
    this.composer.layout.hidden = this.sideTab !== 'layout';
    this.detailsPanel.hidden = this.sideTab !== 'details';
  }

  _openSideTab(id) {
    if (this.composer.drawing) {
      this._showEditor();
      toast('Nejdřív dokonči nebo zruš kreslení tvaru.');
      return;
    }
    if (id !== 'color') this._leavePaintMode();
    this.sideTab = id;
    this._showEditor();
    this.side.scrollTop = 0;
    this._renderSideTabs();
    this.composer.render('tab');
  }

  _showEditor() {
    if (!this.mobile.matches) return;
    this.editing = true;
    this._renderLower('tab');
    window.scrollTo({ top: 0 });
  }

  // Keep the preview in place and bring the chosen part's colours within reach.
  _revealPalette() {
    if (this.colorPanel.hidden || this.stageWrap.closest('dialog')) return;
    if (!this.mobile.matches) {
      if (this.side.scrollHeight > this.side.clientHeight && this.paletteBox.getBoundingClientRect().top > this.side.getBoundingClientRect().bottom - 120) {
        this.colorHead.scrollIntoView({ block: 'center' });
      }
      return;
    }
    const pinned = getComputedStyle(this.stageWrap).position === 'sticky';
    const top = pinned ? this.subtabs.getBoundingClientRect().bottom : this.subtabs.offsetHeight + document.querySelector('.top').offsetHeight;
    const target = this.tapMode === 'paint' ? this.hintEl : this.colorHead;
    window.scrollBy({ top: target.getBoundingClientRect().top - top - 4 });
  }

  // On a computer the photo and the panels below share the window, and the split can move.
  _stageResizer(layout) {
    const saved = safeStorage.get(STAGE_SPLIT);
    if (saved) layout.style.setProperty('--stage-h', saved);
    const set = (percent) => {
      const value = `${Math.max(30, Math.min(80, percent)).toFixed(1)}%`;
      layout.style.setProperty('--stage-h', value);
      safeStorage.set(STAGE_SPLIT, value);
    };
    return el('div', {
      class: 'stage-resize', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Výška náhledu', title: 'Tažením změníš výšku náhledu', tabindex: 0,
      onpointerdown: (e) => e.currentTarget.setPointerCapture(e.pointerId),
      onpointermove: (e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) set(((e.clientY - layout.getBoundingClientRect().top) / layout.offsetHeight) * 100);
      },
      onkeydown: (e) => {
        const step = { ArrowUp: -4, ArrowDown: 4 }[e.key];
        if (!step) return;
        e.preventDefault();
        set((this.stageWrap.offsetHeight / layout.clientHeight) * 100 + step);
      },
    });
  }

  _renderBars() {
    this.viewBar.replaceChildren(...VIEWS.map((v) => el('button', {
      class: this.photo.view === v.id ? 'on' : '', 'aria-pressed': String(this.photo.view === v.id),
      onclick: () => {
        this.photo.setView(v.id);
        this._renderBars();
      },
    }, v.label)));
    this.tapBar.replaceChildren(...[['select', 'Výběr'], ['paint', 'Barvení']].map(([id, label]) => el('button', {
      class: this.tapMode === id ? 'on' : '', 'aria-pressed': String(this.tapMode === id),
      'aria-label': label, title: id === 'select' ? 'Klepnutí na fotku vybere, co barvíš' : 'Vybereš barvu a klepnutím přebarvíš jednotlivé korálky',
      onclick: () => {
        this._setTapMode(id);
      },
    }, icon(id === 'select' ? 'cursor' : 'brush'), el('span', {}, label))));
    const surface = SURFACE_LIST.find((s) => s.id === store.design.surface) ?? SURFACE_LIST[0];
    const select = el('select', {
      'aria-label': 'Podložka pod náramkem',
      onchange: () => {
        if (select.value === store.design.surface) return;
        store.snapshot();
        store.design.surface = select.value;
        this.photo.show(store.design);
        this._renderBars();
        store.notify('meta');
      },
    }, SURFACE_LIST.map((s) => el('option', { value: s.id, selected: surface.id === s.id }, s.label)));
    this.surfaceSelect.replaceChildren(el('i', { class: 'sample ' + surface.id }),
      el('span', {}, 'Podložka'), el('b', {}, surface.label), icon('down'), select);
  }

  _renderUndo() {
    this.undoBar.children[0].disabled = !store.past.length;
    this.undoBar.children[1].disabled = !store.future.length;
  }

  _renderTitle() {
    const d = store.design;
    const part = d.parts[0];
    let sub = TECHNIQUES[part.tech].label;
    if (d.parts.length > 1) sub = `Sada, ${d.parts.length} ${plural(d.parts.length, 'část', 'části', 'částí')}`;
    if (part.tech === 'peyote') {
      const size = bandSize(part);
      sub = `${part.params.w} × ${part.params.n} korálků · ${czNumber(size.width / 10)} × ${czNumber(size.length / 10)} cm`;
    }
    const rename = iconButton('pen', 'Upravit název návrhu', () => {
      this._openSideTab('details');
      const name = this.formBox.querySelector('input');
      name.focus();
      name.select();
    });
    this.titleBox.replaceChildren(
      el('div', {}, el('h1', { title: d.name }, d.name || 'Bez názvu'), rename),
      el('small', {}, icon('ruler'), sub));
    this.stageWrap.dataset.surface = d.surface;
  }

  // First row: kinds of objects. Second row: all of that kind at once, or each alone.
  _renderSlots() {
    const d = store.design;
    const current = groupOfSlot(d, store.selected);
    this.colorPanel.classList.toggle('painting', this.tapMode === 'paint');
    this.slotsBox.replaceChildren(
      ...groupsOf(d).map((g) => {
        const codes = [...new Set(g.slots.map((i) => d.slots[i].code))];
        const on = g.name === current.name;
        const detail = g.slots.length > 1
          ? (codes.length === 1 ? 'všechny stejné' : `${g.slots.length} ${plural(g.slots.length, 'kus', 'kusy', 'kusů')}`)
          : displayCode(codes[0]) || czName(codes[0]);
        return el('button', {
          class: `slot${on ? ' on' : ''}`, role: 'radio', 'aria-checked': String(on),
          onclick: () => this._selectGroup(g),
        }, el('span', { class: 'mini' }, codes.slice(0, 4).map((code) => beadSwatch(code))), el('span', {}, g.name, el('small', {}, detail)));
      }),
    );
    if (current.slots.length > 1 && this.composer.figurePart && current.slots.includes(1)) {
      this.memberBox.replaceChildren(
        el('button', {
          class: 'batch', role: 'switch', 'aria-checked': String(store.allInGroup),
          onclick: () => {
            if (store.allInGroup) this._selectSlot(store.selected);
            else { store.allInGroup = true; store.notify('meta'); }
          },
        }, el('i'), 'Barvit všechny motivy najednou'),
      );
    } else if (current.slots.length > 1) {
      this.memberBox.replaceChildren(
        el('button', {
          class: `member${store.allInGroup ? ' on' : ''}`, role: 'radio', 'aria-checked': String(store.allInGroup),
          onclick: () => this._selectGroup(current),
        }, 'Všechny najednou'),
        ...current.slots.flatMap((i) => {
          const on = !store.allInGroup && i === store.selected;
          const chip = el('button', {
            class: `member${on ? ' on' : ''}`, role: 'radio', 'aria-checked': String(on),
            onclick: () => this._selectSlot(i),
          }, beadSwatch(d.slots[i].code), d.slots[i].label);
          if (current.name !== EXTRA_GROUP) return [chip];
          return [chip, this._removeExtraButton(i)];
        }),
      );
    } else if (current.name === EXTRA_GROUP) {
      const i = current.slots[0];
      this.memberBox.replaceChildren(
        el('span', { class: 'member' }, beadSwatch(d.slots[i].code), d.slots[i].label),
        this._removeExtraButton(i),
      );
    } else {
      this.memberBox.replaceChildren();
    }
    this.hintEl.textContent = this.tapMode === 'paint'
      ? 'Vyber barvu a klepni na jednotlivé korálky v náhledu. Dalším klepnutím se vrátí původní barva.'
      : '';
    const key = `${store.selected}:${store.allInGroup}:${this.tapMode}`;
    if (this.lastSelected !== key) {
      this.lastSelected = key;
      this._renderLabelField();
      this._showTip();
    }
  }

  _selectGroup(g) {
    store.selected = g.slots[0];
    store.allInGroup = g.slots.length > 1;
    this._leavePaintMode();
    store.notify('meta');
  }

  _selectSlot(i) {
    store.selected = i;
    store.allInGroup = false;
    this._leavePaintMode();
    store.notify('meta');
  }

  // A picked tile is about to get a colour or a shape, so the panel must offer one.
  _selectTile(slot) {
    if (this.sideTab !== 'shape') this.sideTab = 'color';
    this._selectSlot(slot);
  }

  _leavePaintMode() {
    if (this.tapMode === 'select') return;
    this.tapMode = 'select';
    this._renderBars();
  }

  _setTapMode(id) {
    const wasPainting = this.tapMode === 'paint';
    this.tapMode = id;
    if (id === 'paint') {
      if (!wasPainting) this.paintCode = store.design.slots[store.selected]?.code;
      this._openSideTab('color');
    }
    this._renderBars();
    store.notify('meta');
    if (id === 'paint') this._revealPalette();
  }

  _removeExtraButton(slot) {
    return el('button', {
      class: 'member-remove', title: 'Smaže barvu a vrátí tyhle korálky do původního stavu', 'aria-label': 'Vrátit přebarvené korálky',
      onclick: () => {
        store.snapshot();
        removeExtraColor(store.design, slot);
        this._afterExtrasChanged();
      },
    }, icon('x'));
  }

  // Colours of single beads come and go by themselves, so selection may need to move.
  _afterExtrasChanged() {
    const d = store.design;
    if (store.selected >= d.slots.length) {
      store.selected = groupsOf(d).find((g) => g.slots.length > 1)?.slots[0] ?? 0;
      store.allInGroup = false;
    }
    store.notify('structure');
    this._showTip();
  }

  _paintSlot() {
    return this.tapMode === 'paint' ? extraSlotFor(store.design, this.paintCode) : store.selected;
  }

  _onTapBead(b) {
    if (this.composer.drawing || this.stageWrap.closest('dialog')) return;
    if (this.tapMode !== 'paint') {
      if (this.sideTab !== 'color' || (this.mobile.matches && !this.editing)) this._openSideTab('color');
      this._selectSlot(b.slot);
      this._revealPalette();
      return;
    }
    const d = store.design;
    store.snapshot();
    const current = d.slots[b.slot];
    if (current?.group === EXTRA_GROUP && current.code === this.paintCode) resetBead(d, b);
    else setBeadSlot(d, b, extraSlotFor(d, this.paintCode));
    pruneExtras(d);
    d.colorway = null;
    this._afterExtrasChanged();
  }

  // Name a part, say a child's name for each heart. It shows in the guide and the message.
  _renderLabelField() {
    const slot = store.design.slots[store.selected];
    if (!slot || store.allInGroup || this.tapMode === 'paint' || slot.group === EXTRA_GROUP) {
      this.labelBox.replaceChildren();
      return;
    }
    const input = el('input', { class: 'input', value: slot.label, maxlength: 40, oninput: (e) => {
      slot.label = e.target.value || ' ';
      const single = groupOfSlot(store.design, store.selected).slots.length === 1;
      if (single) slot.group = slot.label;
      this._renderSlots();
      store.notify('text');
    } });
    this.labelBox.replaceChildren(el('label', { class: 'field' }, 'Název vybrané části', input));
  }

  // Names of catalogue colours often say the finish already.
  _hoverTip(code) {
    const name = czName(code);
    const finish = finishLabel(bead(code).finish);
    const details = [displayCode(code), name.includes(finish) ? null : finish].filter(Boolean);
    this.tip.replaceChildren(el('b', {}, name), details.length ? ` · ${details.join(' · ')}` : '');
  }

  _showTip() {
    const d = store.design;
    if (this.tapMode === 'paint') {
      this.tip.replaceChildren(el('b', {}, 'Přebarvuješ barvou'), `: ${colorTitle(this.paintCode)}`);
      return;
    }
    const slot = d.slots[store.selected];
    if (!slot) return;
    const g = groupOfSlot(d, store.selected);
    const name = store.allInGroup ? `${g.name}, všechny najednou` : slot.label;
    const mixed = store.allInGroup && new Set(g.slots.map((i) => d.slots[i].code)).size > 1;
    this.tip.replaceChildren(el('b', {}, name), mixed ? '' : `: ${colorTitle(slot.code)}`);
  }

  _setColor(code) {
    if (this.tapMode === 'paint') {
      this.paintCode = code;
      this._renderPalette();
      this.chart?.refreshToolbar();
      this._showTip();
      return;
    }
    const d = store.design;
    const g = groupOfSlot(d, store.selected);
    const targets = store.allInGroup ? g.slots : [store.selected];
    if (targets.every((i) => d.slots[i].code === code)) return;
    store.snapshot();
    if (store.allInGroup) setGroupColor(d, store.selected, code);
    else d.slots[store.selected].code = code;
    d.colorway = null;
    store.notify('color');
    this._showTip();
  }

  _renderColorways() {
    const d = store.design;
    const list = patternById(d.preset)?.colorways ?? [];
    if (list.length < 2) {
      this.waysBox.replaceChildren();
      return;
    }
    const sets = new Map();
    for (const way of list) {
      const key = way.set ?? '';
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(way);
    }
    const wayButton = (way) => el('button', {
      class: `way${d.colorway === way.name ? ' on' : ''}`, 'aria-pressed': String(d.colorway === way.name),
      onclick: () => {
        store.snapshot();
        applyColorway(d, way);
        store.notify('color');
        this._showTip();
      },
    }, el('span', { class: 'dots' }, [...new Set(Object.values(way.colors).flat())].slice(0, 6).map((key) => el('i', { style: { background: flatColor(codeOf(key)) } }))), way.name);
    const open = this.waysBox.querySelector('details')?.open ?? list.length <= 12;
    this.waysBox.replaceChildren(el('details', { class: 'ways', open },
      el('summary', {}, el('h2', {}, 'Hotové kombinace'), el('span', { class: 'count' }, list.length), icon('down')),
      [...sets.entries()].map(([name, ways]) => [
        name ? el('h3', { class: 'way-set' }, name) : null,
        el('div', { class: 'way-grid' }, ways.map(wayButton)),
      ]),
    ));
  }

  _renderPalette() {
    const g = groupOfSlot(store.design, store.selected);
    const mixed = store.allInGroup && new Set(g.slots.map((i) => store.design.slots[i].code)).size > 1;
    const current = this.tapMode === 'paint' ? this.paintCode : mixed ? null : store.design.slots[store.selected]?.code;
    // Keep focus and scroll position when a colour changes, even in a long result list.
    for (const button of this.colorPanel.querySelectorAll('.swatch')) {
      const on = current === button.dataset.code;
      if (button.classList.contains('on') === on) continue;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
  }

  _swatch(code) {
    return el('button', {
      class: 'swatch', 'data-code': code, 'aria-pressed': 'false', title: colorTitle(code), 'aria-label': colorTitle(code),
      onclick: () => this._setColor(code),
      onpointerenter: () => this._hoverTip(code),
      onpointerleave: () => this._showTip(),
    }, beadSwatch(code));
  }

  _buildPalette() {
    const shelf = (label, list) => [el('p', { class: 'palette-head' }, label), ...list.map((p) => this._swatch(p.code))];
    this.paletteBox.replaceChildren(
      ...shelf('Lesklé', PALETTE.filter((p) => !isMatte(p.finish))),
      ...shelf('Matné', PALETTE.filter((p) => isMatte(p.finish))),
    );
  }

  // The favourites and the whole catalogue take turns in one place. While the catalogue
  // scrolls, its tools and the name of the colour stay in view.
  _renderCatalog() {
    const tab = (open, label) => el('button', {
      class: `chip${this.catalogOpen === open ? ' on' : ''}`, 'aria-pressed': String(this.catalogOpen === open),
      onclick: () => {
        this.catalogOpen = open;
        this._renderCatalog();
      },
    }, icon(open ? 'search' : 'star'), label, open ? el('span', { class: 'count' }, czNumber(allBeads().length, 0)) : null);
    const family = (id, label, code) => el('button', {
      class: `family${this.family === id ? ' on' : ''}`, 'aria-pressed': String(this.family === id), 'aria-label': label, title: label,
      style: { '--c': flatColor(code) },
      onclick: () => {
        this.family = id;
        this.query = '';
        this._renderCatalog();
      },
      onpointerenter: () => this.tip.replaceChildren(el('b', {}, label)),
      onpointerleave: () => this._showTip(),
    });
    this.paletteBox.hidden = this.catalogOpen;
    this.catalogGrid.hidden = !this.catalogOpen;
    this.colorHead.classList.toggle('open', this.catalogOpen);
    this.colorHead.replaceChildren(
      el('div', { class: 'chips' }, tab(false, 'Oblíbené'), tab(true, 'Celý katalog')),
      ...(this.catalogOpen ? [
        el('input', { class: 'input', type: 'search', placeholder: 'Hledat barvu nebo kód, třeba 0726', 'aria-label': 'Hledat barvu nebo kód', value: this.query, oninput: (e) => {
          this.query = e.target.value.trim();
          this._renderCatalogGrid();
        } }),
        el('div', { class: 'families' },
          FAMILIES.map(([id, label]) => family(id, label, allBeads().find((b) => b.family === id && PALETTE.some((p) => p.code === b.code)).code)),
          family('extra', 'Kameny a kov', extraBeads()[0].code)),
      ] : []),
      this.tip,
    );
    if (this.catalogOpen) this._renderCatalogGrid();
  }

  _renderCatalogGrid() {
    let items;
    if (this.query) items = searchBeads(this.query);
    else if (this.family === 'extra') items = extraBeads();
    else items = allBeads().filter((b) => b.family === this.family && !b.extra).sort(lightToDark);
    this.catalogGrid.replaceChildren(...items.map((b) => this._swatch(b.code)));
    if (!items.length) this.catalogGrid.append(el('p', { class: 'hint', role: 'status' }, 'Žádná shoda. Zkus jinou barvu nebo kód.'));
    this._renderPalette();
  }

  _renderForm() {
    const d = store.design;
    this.formBox.replaceChildren(
      el('label', { class: 'field' }, 'Název návrhu',
        el('input', { class: 'input', value: d.name, maxlength: 80, oninput: (e) => {
          d.name = e.target.value;
          store.notify('text');
        } })),
      el('div', { class: 'field-row' },
        el('label', { class: 'field' }, 'Obvod zápěstí (cm)',
          el('input', { class: 'input', type: 'number', min: 10, max: 26, step: 0.5, value: d.wrist, onchange: (e) => {
            const v = Math.max(10, Math.min(26, Number(e.target.value) || d.wrist));
            e.target.value = v;
            store.snapshot();
            applyWrist(d, v);
            store.notify('geometry');
          } })),
        el('label', { class: 'field' }, 'Spona a řetízek',
          el('select', { class: 'input', onchange: (e) => {
            store.snapshot();
            d.metal = e.target.value;
            store.notify('structure');
          } }, METALS.map(([id, label]) => el('option', { value: id, selected: id === d.metal }, label)))),
      ),
      el('label', { class: 'field' }, 'Poznámka',
        el('textarea', { class: 'input', placeholder: 'Komu to je, co má které srdíčko znamenat…', maxlength: 500, oninput: (e) => {
          d.note = e.target.value;
          store.notify('text');
        } }, d.note)),
    );
  }

  // --- Lower area ---

  _renderLower(kind) {
    const d = store.design;
    const part = paintablePart(d);
    const hasStrands = d.parts.some((p) => p.tech === 'strand');
    const hasSettings = d.parts.some((p) => TECHNIQUES[p.tech].mod.settings);
    const tabs = [];
    if (part) tabs.push(['chart', 'Schéma a kreslení']);
    else if (hasStrands) tabs.push(['chart', 'Pořadí korálků']);
    else if (hasSettings) tabs.push(['chart', 'Nastavení vzoru']);
    tabs.push(['guide', 'Návod a materiál']);
    if (!tabs.find(([id]) => id === this.tab)) this.tab = tabs[0][0];
    const mobile = this.mobile.matches;
    const editing = mobile && this.editing;
    this.layout.classList.toggle('editing', editing);
    const visibleTabs = mobile ? [['edit', 'Úpravy'], ...tabs] : tabs;
    this.subtabs.replaceChildren(...visibleTabs.map(([id, label]) => {
      const active = editing ? id === 'edit' : this.tab === id;
      const title = mobile ? ({ chart: part ? 'Schéma' : 'Vzor', guide: 'Návod', edit: 'Úpravy' })[id] : label;
      return el('button', {
        class: active ? 'on' : '', role: 'tab', 'aria-selected': String(active),
        onclick: () => {
          this.editing = id === 'edit';
          if (!this.editing) this.tab = id;
          this._renderLower('tab');
          this.lower.scrollTop = 0;
          if (mobile) window.scrollTo({ top: 0 });
        },
      }, icon({ chart: 'chart', guide: 'book', edit: 'settings' }[id]), title);
    }));
    this.tabChart.hidden = editing || this.tab !== 'chart';
    this.tabGuide.hidden = editing || this.tab !== 'guide';
    if (editing) return;

    if (this.tab === 'chart') {
      if (part) this._renderChartTab(part);
      else if (hasStrands) this._renderStrandTab();
      else if (hasSettings) this._renderTechniqueSettings();
      else this.tabChart.replaceChildren();
    }
    if (this.tab === 'guide') this.redrawGuide = renderGuide(this.tabGuide, d, { onPrint: () => this._print() });
  }

  _renderChartTab(part) {
    if (!this.chart || this.chart.dom.parentElement !== this.tabChart) {
      this.chart?.destroy();
      this.tabChart.replaceChildren();
      this.chart = new ChartEditor(this.tabChart, part, {
        getSlot: () => this._paintSlot(),
        getColor: () => this.tapMode === 'paint' ? this.paintCode : store.design.slots[store.selected]?.code,
        chooseColor: () => this._setTapMode('paint'),
        onChange: () => {
          this.chart.draw();
          this._onPaint();
        },
      });
      this.tabChart.append(el('p', { class: 'hint chart-hint' },
        'Šířku pásu, rozestupy a velikost korálků upravíš v záložce ',
        el('button', { class: 'linkish', onclick: () => this._openSideTab('layout') }, 'Rozložení'), '.'));
    }
    this.chart.setPart(part);
    this.chart.refreshToolbar();
  }

  _onPaint() {
    clearTimeout(this.paintTimer);
    this.paintTimer = setTimeout(() => {
      pruneExtras(store.design);
      store.selected = Math.min(store.selected, store.design.slots.length - 1);
      this.photo.show(store.design);
      store.notify('meta');
    }, 70);
  }

  _renderTechniqueSettings() {
    const d = store.design;
    this.chart?.destroy();
    this.chart = null;
    const fields = d.parts.flatMap((part) => (TECHNIQUES[part.tech].mod.settings ?? []).map((f) => {
      const apply = (value) => {
        store.snapshot();
        part.params[f.key] = value;
        delete part.params.over; // single recoloured beads no longer line up
        pruneExtras(d);
        d.colorway = d.colorway ?? null;
        store.selected = Math.min(store.selected, d.slots.length - 1);
        store.notify('geometry');
      };
      if (f.type === 'text') {
        return el('label', { class: 'field' }, f.label, el('input', {
          class: 'input', maxlength: f.max, value: part.params[f.key] ?? '', onchange: (e) => apply(e.target.value.toUpperCase().slice(0, f.max)),
        }));
      }
      return el('label', { class: 'field' }, f.label, el('input', {
        class: 'input', type: 'number', min: f.min, max: f.max, value: part.params[f.key] ?? '', placeholder: 'výchozí',
        onchange: (e) => {
          const v = Math.max(f.min, Math.min(f.max, Math.round(Number(e.target.value) || f.min)));
          e.target.value = v;
          apply(v);
        },
      }));
    }));
    this.tabChart.replaceChildren(el('div', { class: 'tpl-grid' }, fields));
  }

  _renderStrandTab() {
    const d = store.design;
    this.chart?.destroy();
    this.chart = null;
    const box = [];
    const update = () => {
      store.notify('structure');
    };
    d.parts.forEach((part) => {
      if (part.tech !== 'strand') return;
      part.params.strands.forEach((strand, si) => {
        box.push(el('div', { class: 'strand' },
          el('h3', {}, `Pramen ${si + 1}`, part.params.strands.length > 1 ? el('button', { class: 'linkish', onclick: () => {
            store.snapshot();
            part.params.strands.splice(si, 1);
            update();
          } }, 'Odebrat') : null),
          el('div', { class: 'seq' },
            strand.seq.map((item, ii) => el('span', { class: 'seq-item' },
              beadSwatch(d.slots[item[0]]?.code ?? d.slots[0].code),
              el('select', { 'aria-label': 'Barva', onchange: (e) => {
                store.snapshot();
                item[0] = Number(e.target.value);
                update();
              } }, d.slots.map((s, i) => el('option', { value: i, selected: i === item[0] }, s.label))),
              el('input', { type: 'number', min: 1, max: 200, value: item[1], 'aria-label': 'Počet', onchange: (e) => {
                store.snapshot();
                item[1] = Math.max(1, Math.min(200, Math.round(Number(e.target.value) || 1)));
                update();
              } }),
              el('select', { 'aria-label': 'Typ korálku', onchange: (e) => {
                store.snapshot();
                item[2] = e.target.value;
                update();
              } }, STRAND_SHAPES.map((id) => el('option', { value: id, selected: (item[2] ?? 'rocaille11') === id }, SHAPES[id].label))),
              strand.seq.length > 1 ? el('button', { title: 'Odebrat', 'aria-label': 'Odebrat', onclick: () => {
                store.snapshot();
                strand.seq.splice(ii, 1);
                update();
              } }, icon('x')) : null,
            )),
            el('button', { class: 'btn small', onclick: () => {
              store.snapshot();
              strand.seq.push([store.selected, 6]);
              update();
            } }, icon('plus'), 'Přidat'),
          ),
        ));
      });
      box.push(el('button', { class: 'btn small', onclick: () => {
        store.snapshot();
        part.params.strands.push({ seq: [[store.selected, 30]] });
        update();
      } }, icon('plus'), 'Přidat pramen'));
    });
    this.tabChart.replaceChildren(...box);
  }

  // --- Actions ---

  _surprise() {
    const d = store.design;
    store.snapshot();
    const pool = PALETTE.filter((p) => SURPRISE.includes(p.key)).map((p) => p.code);
    const taken = new Set([d.slots[0].code]);
    d.slots.forEach((slot, i) => {
      if (i === 0 && slot.group === 'Podklad') return;
      if (['Konce', 'Mezičlánky'].includes(slot.group)) return;
      let code;
      let guard = 0;
      do {
        code = pool[Math.floor(Math.random() * pool.length)];
      } while (taken.has(code) && guard++ < 30);
      taken.add(code);
      slot.code = code;
    });
    d.colorway = null;
    store.notify('color');
    this._showTip();
  }

  // Changes to a design that is already saved could be a fix or a new variant, so ask.
  _save() {
    const target = savedTarget();
    if (!target) {
      this._saveAs(false);
      return;
    }
    const choose = (asNew) => {
      dialog.close();
      this._saveAs(asNew);
    };
    const dialog = el('dialog', {},
      el('h2', {}, 'Uložit změny'),
      el('p', {}, `Chceš přepsat návrh „${target.name}“, nebo zachovat původní verzi a uložit změny zvlášť?`),
      el('div', { class: 'dialog-actions' },
        el('button', { class: 'btn', onclick: () => dialog.close() }, 'Zrušit'),
        el('button', { class: 'btn', onclick: () => choose(false) }, 'Přepsat'),
        el('button', { class: 'btn primary', onclick: () => choose(true) }, 'Uložit jako nový'),
      ),
    );
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  _saveAs(asNew) {
    const before = store.design.name;
    const { ok, name } = saveCurrent({ asNew });
    if (!ok) {
      toast('Uložení se nepovedlo, prohlížeč nepovoluje úložiště.');
      return;
    }
    if (name !== before) {
      this._renderForm();
      this._renderTitle();
    }
    this._renderSaveState();
    toast(`Uloženo do Moje návrhy: ${name}`);
  }

  async _downloadPhoto() {
    toast('Vyvolávám fotku…');
    await new Promise((r) => setTimeout(r, 30));
    const blob = await this.photo.photoBlob().catch(() => null);
    if (!blob) {
      toast('Fotku se nepovedlo vytvořit.');
      return;
    }
    saveFile(blob, `${slug(store.design.name)}.jpg`);
    toast('Fotka je stažená.');
  }

  _shareText() {
    const d = store.design;
    const lines = [`Návrh náramku: ${d.name}`];
    for (const g of groupsOf(d)) {
      const codes = new Set(g.slots.map((i) => d.slots[i].code));
      if (codes.size === 1) lines.push(`${g.name}: ${colorTitle([...codes][0])}`);
      else for (const i of g.slots) lines.push(`${d.slots[i].label}: ${colorTitle(d.slots[i].code)}`);
    }
    lines.push(`Zápěstí: ${czNumber(d.wrist)} cm`);
    if (d.note) lines.push(`Poznámka: ${d.note}`);
    return lines.join('\n');
  }

  _share() {
    const d = store.design;
    const link = shareLink(d);
    if (!link) {
      toast(NO_LINK);
      return;
    }
    const message = `${this._shareText()}\n\n${link}`;
    const fileName = `${slug(d.name)}.jpg`;
    const canShareFiles = !!navigator.canShare?.({ files: [new File([''], fileName, { type: 'image/jpeg' })] });
    const copy = async (text, done) => toast((await copyText(text)) ? done : 'Kopírování se nepovedlo.');
    // On a computer the photo travels through the clipboard, for example into WhatsApp Web.
    const copyPhoto = navigator.maxTouchPoints === 0 && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined'
      ? el('button', { class: 'btn', disabled: true }, 'Připravuju fotku…')
      : null;
    let main;
    if (canShareFiles) {
      // The share sheet needs a fresh tap, so the photo is made before that tap.
      main = el('button', { class: 'btn primary', disabled: true }, 'Připravuju fotku…');
    } else if (navigator.share) {
      main = el('button', { class: 'btn primary', onclick: () => this._shareNative({ title: d.name, text: this._shareText(), url: link }, dialog) }, icon('send'), 'Sdílet');
    } else {
      main = el('button', { class: 'btn primary', onclick: () => copy(message, 'Zpráva je zkopírovaná, stačí ji vložit.') }, 'Kopírovat zprávu');
    }
    const dialog = el('dialog', {},
      el('h2', {}, 'Sdílet návrh'),
      el('p', {}, 'Každý s odkazem uvidí náramek, návod i seznam korálků. Zprávu si můžeš zkopírovat a poslat, komu chceš.'),
      el('p', { class: 'hint' }, 'WhatsApp ukazuje u odkazu vždy stejný obrázek. Pokud chceš ukázat svůj návrh rovnou ve zprávě, přilož fotku.'),
      el('textarea', { class: 'input share-text', readonly: true, 'aria-label': 'Text zprávy' }, message),
      el('div', { class: 'dialog-actions' },
        el('button', { class: 'btn', onclick: () => dialog.close() }, 'Zavřít'),
        el('button', { class: 'btn', onclick: () => copy(link, 'Odkaz je zkopírovaný.') }, icon('link'), 'Jen odkaz'),
        copyPhoto,
        main,
      ),
    );
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    if (!canShareFiles && !copyPhoto) return;
    // The share sheet and the clipboard need a fresh tap, so the photo is made before that tap.
    // Let the dialog paint first, because rendering the photo blocks for a moment.
    setTimeout(async () => {
      const blob = await this.photo.photoBlob(1600, 32).catch(() => null);
      if (copyPhoto) {
        copyPhoto.disabled = !blob;
        copyPhoto.replaceChildren(icon('photo'), blob ? 'Kopírovat fotku' : 'Fotka se nepovedla');
        copyPhoto.onclick = () => this._copyPhoto(blob);
      }
      if (!canShareFiles) return;
      main.disabled = false;
      main.replaceChildren(icon('send'), blob ? 'Sdílet s fotkou' : 'Sdílet');
      const files = blob ? [new File([blob], fileName, { type: 'image/jpeg' })] : undefined;
      main.onclick = () => this._shareNative({ title: d.name, text: message, files }, dialog);
    }, 60);
  }

  async _copyPhoto(blob) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]);
      toast('Fotka je zkopírovaná. Vlož ji do WhatsAppu a přidej k ní zprávu.', 4000);
    } catch (err) {
      console.warn(err);
      toast('Kopírování se nepovedlo. Fotku si můžeš stáhnout tlačítkem Fotka.', 4000);
    }
  }

  async _shareNative(data, dialog) {
    try {
      await navigator.share(data);
      dialog.close();
    } catch (err) {
      if (err.name !== 'AbortError') toast('Sdílení se nepovedlo, použij tlačítko Jen odkaz.');
    }
  }

  _print() {
    const url = this.photo.dataUrl();
    const guide = this.tabGuide.querySelector('.guide');
    guide?.querySelector('.print-photo')?.remove();
    if (url && guide) guide.prepend(el('img', { class: 'print-photo', src: url, alt: '' }));
    requestAnimationFrame(() => window.print());
  }
}

export function slug(name) {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'naramek';
}

import { store, restoreSession, DRAFT_NOTE } from './ui/store.js';
import { decodeShare, decodeVariants } from './core/link.js';
import { toast } from './ui/util.js';
import { renderGallery, renderMine } from './ui/gallery.js';
import { renderCompare } from './ui/compare.js';
import { Designer } from './ui/designer.js';
import { initTheme } from './ui/theme.js';

const app = document.getElementById('app');
let designer = null;

function setActive(route) {
  for (const a of document.querySelectorAll('.tabs a')) {
    const active = a.dataset.route === route;
    a.classList.toggle('on', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function leaveDesigner() {
  if (designer) {
    designer.destroy();
    designer = null;
  }
}

function openDesign(design, options) {
  if (store.open(design, options)) toast(DRAFT_NOTE, 4000);
  location.hash = '#/';
}

function route() {
  const hash = location.hash || '#/';
  if (hash.startsWith('#/n/')) {
    try {
      const design = decodeShare(hash.slice(4));
      const kept = store.open(design);
      toast(kept ? `Otevřený návrh: ${design.name}. ${DRAFT_NOTE}` : `Otevřený návrh: ${design.name}`, kept ? 5000 : undefined);
    } catch (err) {
      console.warn(err);
      toast('Tenhle odkaz na návrh nejde přečíst.');
    }
    history.replaceState(null, '', '#/');
  }
  if (hash.startsWith('#/v/')) {
    const variants = decodeVariants(hash.slice(4));
    if (variants.some((v) => v.design)) {
      leaveDesigner();
      setActive(null);
      renderCompare(app, variants, { openDesign });
      window.scrollTo({ top: 0 });
      return;
    }
    toast('Tenhle odkaz na návrhy nejde přečíst.');
    history.replaceState(null, '', '#/');
  }
  const path = (location.hash || '#/').replace(/^#/, '');
  if (path.startsWith('/vzory')) {
    leaveDesigner();
    setActive('gallery');
    renderGallery(app, { openDesign });
    window.scrollTo({ top: 0 });
    return;
  }
  if (path.startsWith('/moje')) {
    leaveDesigner();
    setActive('mine');
    renderMine(app, { openDesign });
    window.scrollTo({ top: 0 });
    return;
  }
  setActive('design');
  if (!designer) {
    designer = new Designer(app);
    window.scrollTo({ top: 0 });
  }
  window.naramky = { store, designer };
}

initTheme(document.getElementById('theme-toggle'));
restoreSession();
window.addEventListener('hashchange', route);
route();

import * as db from './db.js';
import * as D from './dates.js';
import * as store from './store.js';
import { icon, esc, toast, delegate, sheetOpen, closeSheet } from './ui.js';
import * as sync from './sync.js';
import today from './views/today.js';
import train from './views/train.js';
import workout from './views/workout.js';
import change from './views/change.js';
import eat from './views/eat.js';
import addFood from './views/addfood.js';
import recipes from './views/recipes.js';
import progress from './views/progress.js';
import settings from './views/settings.js';
import onboarding from './views/onboarding.js';
import day from './views/day.js';
import lift from './views/lift.js';
import recipeedit from './views/recipeedit.js';
import recap from './views/recap.js';
import { openQuickLog } from './views/quicklog.js';
import * as fx from './celebrate.js';
import * as rewards from './rewards.js';

const ROUTES = [
  [/^#?\/?$/, today], [/^#\/today$/, today],
  [/^#\/train(?:\/(\w+))?$/, train],
  [/^#\/workout$/, workout],
  [/^#\/change\/(\d{4}-\d{2}-\d{2})$/, change],
  [/^#\/recap(?:\/(\d{4}-\d{2}-\d{2}))?$/, recap],
  [/^#\/recipe-edit\/([\w-]+)$/, recipeedit],
  [/^#\/day\/(\d{4}-\d{2}-\d{2})$/, day],
  [/^#\/lift\/([pcm]:[\w-]+)$/, lift],
  [/^#\/eat(?:\/(today|recipes|plan))?$/, eat],
  [/^#\/add\/(\w+)(?:\/(\d{4}-\d{2}-\d{2}))?$/, addFood],
  [/^#\/recipe\/([\w-]+)$/, recipes],
  [/^#\/progress$/, progress],
  [/^#\/settings$/, settings],
  [/^#\/welcome$/, onboarding],
];

let current = { view: today, params: [] };
const root = document.getElementById('app');

function match(hash) {
  for (const [re, view] of ROUTES) { const m = hash.match(re); if (m) return { view, params: m.slice(1) }; }
  return { view: today, params: [] };
}

export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

function tabbar(active) {
  const t = (id, label, ic, href) => `<a class="tab ${active === id ? 'on' : ''}" href="${href}" ${active === id ? 'aria-current="page"' : ''}>${icon(ic, 24, 'currentColor', active === id ? 2.2 : 1.9)}<span>${label}</span><i class="dot"></i></a>`;
  return `<nav class="tabbar" aria-label="Main"><div class="tabbar-in">${t('today', 'Today', 'sun', '#/today')}${t('train', 'Train', 'dumbbell', '#/train')}
    <button class="fab" data-act="quicklog" aria-label="Log food, a workout, a drink, water or your weight">${icon('plus', 26, '#fff', 2.4)}</button>
    ${t('eat', 'Eat', 'bowl', '#/eat')}${t('progress', 'Progress', 'chart', '#/progress')}</div></nav>`;
}

// ---------------- phone-like screen changes ----------------
// Deeper screens slide in from the right, Back slides them away, tabs fade. Uses the browser's
// View Transitions (Safari 18+); anything older just switches instantly.
const navStack = [location.hash || '#/today'];
const scrollMem = {};
function navKind(hash, prevView, view) {
  const prev = navStack[navStack.length - 1];
  if (hash === prev) return 'none';
  if (navStack.length > 1 && hash === navStack[navStack.length - 2]) { scrollMem[prev] = 0; navStack.pop(); return 'pop'; }
  if (view === prevView && !view.tab) { navStack[navStack.length - 1] = hash; return 'sub'; }
  if (view.tab && prevView.tab) { navStack.length = 0; navStack.push(hash); return view === prevView ? 'sub' : 'tab'; }
  if (view.tab) { navStack.length = 0; navStack.push(hash); return 'pop'; }
  scrollMem[prev] = window.scrollY; navStack.push(hash); return 'push';
}
function withTransition(kind, fn) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (kind === 'none' || reduce || !document.startViewTransition || document.visibilityState !== 'visible') { fn(); return; }
  document.documentElement.dataset.nav = kind;
  try {
    const t = document.startViewTransition(fn);
    // a quick second tap skips the first animation: that's fine, not an error
    t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {});
    t.finished.catch(() => {}).finally(() => { if (document.documentElement.dataset.nav === kind) delete document.documentElement.dataset.nav; });
  } catch { delete document.documentElement.dataset.nav; fn(); }
}
function navigate() {
  const hash = location.hash || '#/today';
  const prevView = current.view;
  const { view } = match(hash);
  const kind = navKind(hash, prevView, view);
  withTransition(kind, () => {
    render();
    if (kind === 'pop' && scrollMem[hash] != null) window.scrollTo(0, scrollMem[hash]);
  });
}

export function render({ keepScroll = false } = {}) {
  if (!store.onboarded() && !location.hash.startsWith('#/welcome')) { location.replace('#/welcome'); return; }
  const { view, params } = match(location.hash || '#/today');
  const changed = view !== current.view || params.join('|') !== current.params.join('|');
  current = { view, params };
  const y = window.scrollY;
  let html;
  try { html = view.render(...params); } catch (e) {
    console.error(e);
    // Never a dead end: on the workout screen, offer to save or discard the workout in progress.
    const onWorkout = location.hash.startsWith('#/workout') && store.currentSession();
    html = `<div class="screen"><div class="card" style="display:flex;flex-direction:column;gap:10px"><h2>Something went wrong</h2><p class="note">${esc(String(e.message))}</p>
      ${onWorkout ? '<button class="btn" data-act="rescueSave">Save what I did and close the workout</button><button class="btn line" data-act="rescueDiscard">Discard this workout</button>' : ''}
      <a class="btn ${onWorkout ? 'ghost' : ''}" href="#/today">Back to Today</a></div></div>`;
  }
  root.innerHTML = html + (view.tab ? tabbar(view.tab) : '');
  if (view.mount) view.mount(root, ...params);
  if (keepScroll && !changed) window.scrollTo(0, y); else if (changed) window.scrollTo(0, 0);
  document.title = view.title ? `${typeof view.title === 'function' ? view.title(...params) : view.title} · Practice` : 'Practice';
}

export const refresh = () => render({ keepScroll: true });

const globalActions = {
  quicklog: () => openQuickLog(),
  rescueSave: async () => { await store.finishSession(); toast('Workout saved'); go('#/today'); },
  rescueDiscard: async () => { await store.discardSession(); toast('Workout discarded'); go('#/today'); },
};

delegate(document.body, () => ({ ...globalActions, ...(current.view.actions || {}) }));

window.addEventListener('hashchange', () => { if (sheetOpen()) closeSheet(true, true); navigate(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { store.clearCaches(); refresh(); sync.syncSoon(); } });

async function boot() {
  await db.init();
  store.syncCustomExercises();
  store.syncMyRecipes();
  await sync.init({ onPulled: () => refresh() });
  render();
  rewards.initRewards();
  sync.syncSoon();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  // Re-render at midnight so "today" rolls over.
  let lastDay = D.today();
  setInterval(() => { if (D.today() !== lastDay) { lastDay = D.today(); store.clearCaches(); refresh(); } }, 60000);
}

// Test hooks (harmless in production).
window.__practice = { db, store, D, go, refresh, fx, rewards, setNow: (iso) => { D.setNow(iso); store.clearCaches(); refresh(); } };

boot();

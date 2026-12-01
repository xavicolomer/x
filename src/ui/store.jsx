/* =====================================================================
   The bridge between the logic and the screens.
   The data layer (app-data.js), analytics and the runtimes call render() whenever S changes, as they always did; here render()
   bumps a version that every screen reading S subscribes to (useKobo), so they draw again. toast(msg) shows one short message.
   Screens keep their own state in React; S stays the one place for what comes from storage.
   ===================================================================== */
let uiVersion = 0;
const uiListeners = new Set();
function render() { uiVersion++; for (const l of uiListeners) l(); }
const uiSubscribe = (l) => { uiListeners.add(l); return () => uiListeners.delete(l); };
/* Re-render when S (or anything render() announces) changes. Returns the version, so effects can depend on it. */
function useKobo() { return useSyncExternalStore(uiSubscribe, () => uiVersion); }

/* One message at a time, at the bottom; a new one replaces it (Toaster, shell.jsx). */
let toastNow = { msg: '', n: 0 };
function toast(msg) { toastNow = { msg: String(msg || ''), n: toastNow.n + 1 }; render(); }

/* Dialogs: a stack, so one dialog can open another over it and closing it goes back (DialogHost, dialogs.jsx). Each entry is a
   function of { close } returning the dialog's element. */
let dialogStack = [];
function showDialog(make) { const id = Math.random().toString(36).slice(2); dialogStack = [...dialogStack, { id, make }]; render(); return () => closeDialogById(id); }
function closeDialogById(id) { dialogStack = dialogStack.filter(d => d.id !== id); render(); }
function closeAllDialogs() { if (dialogStack.length) { dialogStack = []; render(); } }

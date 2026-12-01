/* =====================================================================
   Start: draw the app, then connect to wherever the homes are kept (connect, app-data.js). Every change after that reaches the
   screens through render() (store.jsx).
   ===================================================================== */
createRoot(document.getElementById('root')).render(<App />);
connect().then(() => {
  S.connected = true;
  analyticsStart(S.gaId);                 // on the web, when config.json names one: asks first (analytics.js)
  render();
});

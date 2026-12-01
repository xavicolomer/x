/* =====================================================================
   Dialogs (DESIGN.md, Dialogs). One shape for all of them, so none has to place its own buttons:
   - KoboDialog: a title, the content, and the actions together at the bottom right, Cancel just left of the main one.
   - A dialog that works as you go (Units, Privacy) has no actions: an × at the top right closes it (onClose without actions).
   - Pickers (full): full screen on phones, Done at the top, which stays put while the choices scroll.
   DialogHost draws the stack (showDialog, store.jsx), so one dialog can open another over it and closing it goes back.
   ===================================================================== */
function KoboDialog({ title, children, onClose, actions, primary, cancel = 'Cancel', width = 560, full = false, area = 'dialog', top }) {
  const phone = useMediaQuery('(max-width:760px)');
  const fullScreen = full && phone;
  return (
    <Dialog open onClose={onClose} fullScreen={fullScreen} slotProps={{ paper: { 'data-area': area, sx: { maxWidth: full ? 880 : width } } }} aria-labelledby="dlg-title">
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pr: 4 }}>
        <DialogTitle id="dlg-title" sx={{ flex: 1, minWidth: 0 }}>{title}</DialogTitle>
        {(full || (!actions && !primary)) && (full
          ? <Button onClick={onClose} variant="outlined" size="small" sx={{ mt: 2 }}>Done</Button>
          : <IconButton onClick={onClose} aria-label="Close" sx={{ mt: 2, color: 'text.secondary' }}><XIcon size={20} /></IconButton>)}
      </Stack>
      {top && <Box sx={{ px: 7, pb: 3, borderBottom: 1, borderColor: 'divider' }}>{top}</Box>}
      <DialogContent dividers={!!top} sx={{ display: 'flex', flexDirection: 'column', gap: 5, ...(top ? { pt: 4, borderTop: 0 } : {}) }}>{children}</DialogContent>
      {(actions || primary) && (
        <DialogActions>
          {actions && <Box sx={{ mr: 'auto', display: 'flex', gap: 2 }}>{actions}</Box>}
          <Button onClick={onClose}>{cancel}</Button>
          {primary}
        </DialogActions>
      )}
    </Dialog>
  );
}
function DialogHost() {
  useKobo();
  return <>{dialogStack.map(d => <Fragment key={d.id}>{d.make({ close: () => closeDialogById(d.id) })}</Fragment>)}</>;
}

/* =====================================================================
   Shared parts of every screen. Text from storage (names, notes) goes in as React text, which escapes it: never through
   dangerouslySetInnerHTML.
   ===================================================================== */
/* Kobo's mark: corner brackets round a little house (the logo, DESIGN.md). */
function KoboMark({ size = 28, color = 'currentColor', stroke = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M7 11.5 12 7.5l5 4V17H7z" />
    </svg>
  );
}
/* The top of a page: its title, a line or two about it, and at most one main action at the right (UI_CONTROLS.md: one filled
   button per view). On phones the action goes under the words. */
function PageHeader({ title, intro, action, children }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={4} sx={{ alignItems: { sm: 'flex-end' }, justifyContent: 'space-between', mb: 6 }}>
      <Box sx={{ maxWidth: 680 }}>
        <Typography variant="display" sx={{ fontSize: { xs: 30, sm: 38 }, textWrap: 'balance' }}>{title}</Typography>
        {intro && <Typography color="text.secondary" sx={{ mt: 2 }}>{intro}</Typography>}
        {children}
      </Box>
      {action && <Box sx={{ flexShrink: 0 }}>{action}</Box>}
    </Stack>
  );
}
/* A notice (DESIGN.md, Notices): clay, Lucide's info icon, its words in deep clay. */
function Notice({ children, action, sx }) {
  return <Alert severity="info" icon={<InfoIcon size={20} />} action={action} sx={sx}>{children}</Alert>;
}
/* A number that must line up: sizes, prices, counts (Geist Mono). */
function Num({ children, sx, ...rest }) { return <Typography component="span" variant="num" sx={{ fontSize: 'inherit', ...sx }} {...rest}>{children}</Typography>; }
/* Nothing here yet: what it is and what to do about it. */
function EmptyState({ title, children, action }) {
  return (
    <Paper variant="outlined" sx={{ borderStyle: 'dashed', borderWidth: 1.5, p: { xs: 8, sm: 10 }, textAlign: 'center', gridColumn: '1 / -1' }}>
      <Typography variant="subtitle1" component="p">{title}</Typography>
      {children && <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 520, mx: 'auto' }}>{children}</Typography>}
      {action && <Box sx={{ mt: 4 }}>{action}</Box>}
    </Paper>
  );
}
/* A page's body: the same width and gutters everywhere. */
function PageBody({ children, area }) {
  return <Container maxWidth="lg" data-area={area} sx={{ py: { xs: 6, sm: 10 }, px: { xs: 4, sm: 6 } }}>{children}</Container>;
}
/* Something not rebuilt yet in this branch: a placeholder, so every address still opens. */
function NotYet({ what }) {
  return <EmptyState title={`${what} is being rebuilt`}>This part of Kobo is moving to the new screens. It isn't finished on this branch yet.</EmptyState>;
}

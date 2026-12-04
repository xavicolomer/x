/* =====================================================================
   Shared parts of every screen. Text from storage (names, notes) goes in as React text, which escapes it: never through
   dangerouslySetInnerHTML.
   ===================================================================== */
/* Kobo's mark, the house with walls: a square with a K cut out of it, the K lying on its side, so the cuts leave a house under
   the bar (the logo, DESIGN.md). One colour, filled: green on white, white on green. */
function KoboMark({ size = 28, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill={color} aria-hidden="true">
      <path d="M6 6H42V12H6ZM6 18H15.51L6 27.51ZM32.49 18H42V27.51ZM6 42V36L24 18 42 36V42Z" />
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
function Notice({ children, action, sx, icon }) {          // icon: false when something of its own leads (a picture)
  return <Alert severity="info" icon={icon === undefined ? <InfoIcon size={20} /> : icon} action={action} sx={sx}>{children}</Alert>;
}
/* A round icon button on a card (DESIGN.md, "Round actions"): outlined, 44 px (the touch target), its name in its tooltip and
   for screen readers. Given `href`, it's a link (with its `target` and `rel`). */
function RoundAction({ label, children, sx, ...rest }) {
  return (
    <Tooltip title={label}>
      <IconButton aria-label={label} {...rest}
        sx={{ width: 44, height: 44, border: 1, borderColor: 'divider', color: 'text.primary', '&:hover': { bgcolor: K.surface2, borderColor: 'text.secondary' }, ...sx }}>
        {children}
      </IconButton>
    </Tooltip>
  );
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

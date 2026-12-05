/* =====================================================================
   Kobo's look as an MUI theme (DESIGN.md): white, one green accent, Geist for words and Geist Mono for numbers that line up, pill
   buttons, 10 px panels, a border or a shadow but never both. Spacing is on a 4 px step (theme.spacing(n) = 4n px), so every gap
   is one of 4, 8, 12, 16, 20, 24, 32, 48. Type is six sizes: display 38, h1 28, h2 21, body 15, small 13.5, caption 12.
   The logo, the house with walls (DESIGN.md, Logo), is KoboMark in parts.jsx: one colour, filled, and always coloured from K.
   K.accent on white, white on K.accent (the icon), K.accent on K.accentSoft (Kobo's author picture). The tab icon in
   src/index.html can't read K, so it has the green written out. K's colours are copied in :root in src/index.html and in
   landing/landing.css (the landing page): change all three together.
   ===================================================================== */
const K = {
  bg: '#ffffff', scene: '#f2f2f0', surface: '#ffffff', surface2: '#f4f4f2', fg: '#141414', muted: '#6a6a66', line: '#e7e7e4',
  accent: '#2c6b58', accentSoft: '#e8f2ee', clay: '#a5543f', claySoft: '#f8ece7', clayInk: '#8a4430', bad: '#b2391b', badBg: '#fcebe5', star: '#b77a0a',
  elev: '0 6px 24px rgba(17, 17, 17, .08)',
  font: '"Geist", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};
const koboTheme = createTheme({
  spacing: 4,
  shape: { borderRadius: 10 },
  palette: {
    mode: 'light',
    primary: { main: K.accent, contrastText: '#ffffff', light: K.accentSoft },
    secondary: { main: K.clay, contrastText: '#ffffff' },
    error: { main: K.bad, light: K.badBg },
    warning: { main: K.clay, light: K.claySoft, dark: K.clayInk },
    text: { primary: K.fg, secondary: K.muted },
    divider: K.line,
    background: { default: K.bg, paper: K.surface },
    grey: { 50: K.scene, 100: K.surface2 },
    action: { hover: 'rgba(20, 20, 20, .04)', selected: K.accentSoft },
  },
  typography: {
    fontFamily: K.font,
    fontSize: 15, htmlFontSize: 16,
    display: { fontSize: 38, fontWeight: 800, letterSpacing: '-.025em', lineHeight: 1.05 },
    h1: { fontSize: 28, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.15 },
    h2: { fontSize: 21, fontWeight: 600, letterSpacing: '-.01em', lineHeight: 1.25 },
    h3: { fontSize: 17, fontWeight: 600, lineHeight: 1.3 },
    h4: undefined, h5: undefined, h6: undefined,
    subtitle1: { fontSize: 15, fontWeight: 700, lineHeight: 1.35 },
    subtitle2: { fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' },
    body1: { fontSize: 15, lineHeight: 1.55 },
    body2: { fontSize: 13.5, lineHeight: 1.5 },
    caption: { fontSize: 12, lineHeight: 1.45 },
    button: { fontSize: 14, fontWeight: 700, textTransform: 'none', letterSpacing: 0 },
    overline: { fontSize: 12, fontWeight: 700, letterSpacing: '.06em' },
    num: { fontFamily: K.mono, fontVariantNumeric: 'tabular-nums' },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { backgroundColor: K.bg } } },
    MuiTypography: { defaultProps: { variantMapping: { display: 'h1', h1: 'h1', h2: 'h2', h3: 'h3', num: 'span' } } },
    MuiButtonBase: { defaultProps: { disableRipple: false } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 999, paddingInline: 18, minHeight: 40 },
        sizeSmall: { minHeight: 32, paddingInline: 12, fontSize: 13 },
        sizeLarge: { minHeight: 48, paddingInline: 24, fontSize: 15 },
        outlined: { borderColor: K.line, color: K.fg, '&:hover': { borderColor: K.line, backgroundColor: K.surface2 } },
        text: { '&:hover': { backgroundColor: K.surface2 } },
      },
    },
    MuiIconButton: { styleOverrides: { root: { '&:hover': { backgroundColor: K.surface2 } } } },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 600, fontSize: 13.5, height: 34 },
        sizeSmall: { height: 26, fontSize: 12 },
        outlined: { borderColor: K.line, backgroundColor: K.surface },
        filled: {},
      },
    },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { rounded: { borderRadius: 10 } } },
    MuiCard: { defaultProps: { variant: 'outlined' }, styleOverrides: { root: { borderColor: K.line, borderRadius: 10 } } },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'inherit' }, styleOverrides: { root: { backgroundColor: K.bg, borderBottom: `1px solid ${K.line}` } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 44 }, indicator: { height: 2 } } },
    MuiTab: { styleOverrides: { root: { minHeight: 44, minWidth: 0, paddingInline: 12, fontWeight: 700, fontSize: 14, color: K.muted } } },
    MuiMenu: { defaultProps: { slotProps: { paper: { elevation: 0, sx: { boxShadow: K.elev, minWidth: 220 } } } } },
    MuiMenuItem: { styleOverrides: { root: { fontSize: 14.5, minHeight: 40 } } },
    MuiTooltip: { defaultProps: { arrow: false }, styleOverrides: { tooltip: { backgroundColor: K.fg, fontSize: 12.5, fontWeight: 600, borderRadius: 8 } } },
    // Dialogs (DESIGN.md, Dialogs): room around everything, a calm title, the buttons together at the bottom right
    // a full-screen one (KoboDialog's full, on a phone) keeps MUI's own: no margin, no corners, the whole screen
    MuiDialog: { defaultProps: { scroll: 'paper' }, styleOverrides: { paper: ({ ownerState }) => (ownerState.fullScreen ? {}
      : { borderRadius: 14, boxShadow: K.elev, margin: 16, width: 'calc(100% - 32px)' }) } },
    // 28 px of room at the sides, 20 px on phones (760 px and narrower, as everywhere in Kobo)
    MuiDialogTitle: { styleOverrides: { root: { fontSize: 21, fontWeight: 600, letterSpacing: '-.01em', padding: '24px 28px 8px', '@media (max-width:760px)': { paddingInline: 20 } } } },
    MuiDialogContent: { styleOverrides: { root: { padding: '8px 28px 16px', '@media (max-width:760px)': { paddingInline: 20 } } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '12px 28px 24px', gap: 8, '& > :not(style) ~ :not(style)': { marginLeft: 0 }, '@media (max-width:760px)': { paddingInline: 20 } } } },
    MuiTextField: { defaultProps: { variant: 'outlined', fullWidth: true } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 10, backgroundColor: K.surface2, fontSize: 16 }, notchedOutline: { borderColor: K.line } } },
    MuiInputLabel: { styleOverrides: { root: { fontSize: 15 } } },
    MuiSwitch: { defaultProps: { color: 'primary' } },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 10, padding: '10px 16px', fontSize: 14, alignItems: 'flex-start' },
        standardWarning: { backgroundColor: K.claySoft, color: K.clayInk, border: `1px solid ${alpha(K.clay, 0.16)}`, '& .MuiAlert-icon': { color: K.clayInk } },
        standardInfo: { backgroundColor: K.claySoft, color: K.clayInk, border: `1px solid ${alpha(K.clay, 0.16)}`, '& .MuiAlert-icon': { color: K.clayInk } },
      },
    },
    MuiSnackbarContent: { styleOverrides: { root: { backgroundColor: K.fg, borderRadius: 10, fontWeight: 600 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 700, borderColor: K.line } } },
    MuiLink: { defaultProps: { underline: 'hover' } },
    MuiDivider: { styleOverrides: { root: { borderColor: K.line } } },
  },
});

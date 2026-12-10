import { createElement, Fragment, useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, useReducer, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ThemeProvider, createTheme, CssBaseline, GlobalStyles, alpha,
  AppBar, Toolbar, Box, Stack, Container, Grid, Paper, Divider,
  Typography, Link, Button, IconButton, ButtonBase, Tabs, Tab, Chip, Avatar, Tooltip, Badge,
  Menu, MenuItem, ListItemIcon, ListItemText, List, ListItem, ListItemButton, ListSubheader, Popover,
  Card, CardActionArea, CardMedia, CardContent, CardActions,
  Dialog, DialogTitle, DialogContent, DialogActions, Snackbar, Alert, AlertTitle,
  TextField, Select, FormControl, FormGroup, FormLabel, FormHelperText, InputLabel, InputAdornment, OutlinedInput, FormControlLabel,
  Switch, Checkbox, Radio, RadioGroup, Slider, Autocomplete,
  ToggleButton, ToggleButtonGroup, Skeleton, CircularProgress, LinearProgress, Rating,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  Accordion, AccordionSummary, AccordionDetails, Breadcrumbs,
  useMediaQuery, Slide, Fade, Collapse, Drawer, SwipeableDrawer, Modal,
} from '@mui/material';
// Lucide icons (DESIGN.md, Icons): a name missing here fails the build, so add it before using it.
import {
  AppWindowIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, ArrowUpDownIcon, BanIcon, BookmarkIcon, BadgeCheckIcon, BoxIcon, CalendarIcon, CameraIcon,
  CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, CircleCheckIcon, CircleHelpIcon, CircleXIcon, ClockIcon,
  CopyIcon, CopyPlusIcon, DoorClosedIcon, DoorOpenIcon, DownloadIcon, EllipsisVerticalIcon, ExpandIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon, FileIcon,
  FilterIcon, FlagIcon, FocusIcon, FolderOpenIcon, FrameIcon, GlobeIcon, Grid2x2Icon, HammerIcon, HistoryIcon, HouseIcon, HousePlusIcon, ImageIcon, ImagePlusIcon,
  InfoIcon, LampIcon, LayersIcon, LightbulbIcon, LightbulbOffIcon, LayoutGridIcon, LinkIcon, ListIcon, LockIcon, LockOpenIcon, LogOutIcon, MailIcon, MapPinIcon,
  MaximizeIcon, MegaphoneIcon, MenuIcon, MessageSquareTextIcon, Minimize2Icon, MinusIcon, MoonIcon, MoreHorizontalIcon, MoveIcon,
  PackageIcon, PackageOpenIcon, PaintbrushIcon, PanelBottomCloseIcon, PanelBottomOpenIcon, PanelTopCloseIcon, PanelTopOpenIcon, PaletteIcon, PencilIcon, PlusIcon, ProjectorIcon, Redo2Icon, Rotate3dIcon, RotateCcwIcon, RotateCwIcon,
  RulerIcon, SaveIcon, ScissorsIcon, SearchIcon, SendIcon, SettingsIcon, Share2Icon, ShieldCheckIcon, ShoppingCartIcon,
  SlidersHorizontalIcon, SofaIcon, SquareDashedIcon, StarIcon, StoreIcon, SunIcon, TagIcon, ThumbsUpIcon, ToolboxIcon, TrashIcon,
  TriangleAlertIcon, Undo2Icon, UploadIcon, UserIcon, UserPlusIcon, UsersIcon, WrenchIcon, XIcon,
} from 'lucide-react';
// The phone's menu of sections (shell.jsx: NAV_ICONS); its other sections' icons are in the list above.
import { BookOpenIcon, CompassIcon } from 'lucide-react';
// The Catalogue's: its groups and the icons of tools, fixings and supplies (kits.js names them).
import {
  BoltIcon, CircleDotIcon, CylinderIcon, DrillIcon, DropletIcon, EraserIcon, Flower2Icon, GripHorizontalIcon, LampFloorIcon, PaintRollerIcon, PinIcon,
  RulerDimensionLineIcon, SliceIcon, StickyNoteIcon, SyringeIcon, TestTubeIcon, TriangleRightIcon, WallpaperIcon, PlugIcon, ToggleRightIcon, SparklesIcon,
} from 'lucide-react';
// The tool comparisons (pages/compare.jsx): a tool card's Compare, and the machines' icons.
import { FlaskConicalIcon, PrinterIcon, ScaleIcon, ZapIcon } from 'lucide-react';
// The studio: its Paint tool, and in the Room tab a radiator's and a rail's lines in the tree, a moulding taken out of its link, a
// wall's view buttons, and the icons of its pages' sections and choices (a wall's layout, the kinds of finish, the kinds of moulding).
// One icon, one meaning: before reusing one here, check it doesn't already stand for something else in the studio.
import {
  Columns4Icon, HeaterIcon, LayoutTemplateIcon, PaintBucketIcon, PanelBottomIcon, RectangleHorizontalIcon, RepeatIcon, Rows2Icon,
  SeparatorHorizontalIcon, ShapesIcon, SplineIcon, SquareIcon, SquareSquareIcon, SquircleIcon, SwatchBookIcon, UnlinkIcon, ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react';

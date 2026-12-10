// Kobo's board photos as data URLs (CC0 scans, CREDITS.md beside this file; made by tools/board_textures.py). A module of its own,
// loaded with import() the first time a board is drawn (boardPhotos in finish.js): the offline file and claude.ai fold it in, the
// web splits it into assets/, so a page that never shows a board never fetches it.
import pine from './pine.jpg';
import plywood from './plywood.jpg';
import mdf from './mdf.jpg';
import hardboard from './hardboard.jpg';
import osb from './osb.jpg';

export const BOARD_PHOTOS = { pine, plywood, mdf, hardboard, osb };

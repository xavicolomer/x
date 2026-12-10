/* The tool comparisons, whole, with their helpers (format.js): what the app's article page loads the first time it's opened
   (import(): a file of its own under assets/ on the web, folded into the offline and claude.ai files). The Catalogue's list needs
   only their titles, which the build puts in the page as COMPARE_INDEX (build.mjs). */
import drillDrivers from '../data/compare/drill-drivers.json';
import boardSaws from '../data/compare/board-saws.json';
import sanders from '../data/compare/sanders.json';
import clamps from '../data/compare/clamps.json';
import printers from '../data/compare/3d-printers.json';
import resin from '../data/compare/resin-printers.json';
import lasers from '../data/compare/laser-cutters.json';
import { COMPARE_ORDER } from './format.js';

const ALL = [drillDrivers, boardSaws, sanders, clamps, printers, resin, lasers];
export const ARTICLES = COMPARE_ORDER.map(id => ALL.find(a => a.id === id)).filter(Boolean);
export * from './format.js';

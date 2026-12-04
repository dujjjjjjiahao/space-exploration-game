// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area — the whole star system is visible at once, like a chart table — and the renderer
// scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };
export const STAR = { x: 640, y: 360, radius: 46 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 10,
  accel: 340, // px/s^2 at full thrust
  maxSpeed: 270, // px/s; the drag below caps it well under this on long burns
  drag: 0.35, // exponential damping per second: thrust and drift you can see
  fuelMax: 100,
  fuelBurn: 1.15, // fuel per second at full thrust
  reserveFuel: 15, // emergency tank, granted once when fuel first hits zero
  hullMax: 100,
  hullHit: 12, // hull lost to one asteroid strike
  invulnerable: 1.2, // seconds of grace after a strike
  scanRange: 130, // how close to a planet a scan can start
  scanTime: 1.2, // seconds holding E to finish a scan
  collectRange: 26, // how close to a site a harvest can start
  collectTime: 0.8, // seconds holding E to finish a harvest
  refuelRange: 46, // how close to Haven Relay a refuel can start
  refuelTime: 1.5, // seconds holding E to fill the tank
  scanData: 5, // survey data granted for each completed scan
};

export const STATION = {
  name: 'Haven Relay',
  orbit: 60, // distance from the star
  angle0: 3.8,
  speed: 0.03, // radians per second around the star
};

// Six worlds, near to far. The further a world, the richer its sites and the more fuel the
// trip costs — the map rewards going further, and fuel makes every route a decision.
export const PLANETS = [
  {
    name: 'Vireo', orbit: 90, angle0: 0.6, speed: 0.02, size: 30,
    color: '#7ec850', dark: '#3f6b2a',
    sites: [
      { name: 'Verdant Flats', kind: 'ore', amount: 30, angle: 0.5, dist: 40 },
      { name: 'Spore Caves', kind: 'data', amount: 25, angle: 2.6, dist: 40 },
    ],
  },
  {
    name: 'Kestrel', orbit: 135, angle0: 2.4, speed: 0.015, size: 26,
    color: '#e08a3c', dark: '#7a4416',
    sites: [
      { name: 'Ember Ridges', kind: 'ore', amount: 35, angle: 1.1, dist: 36 },
      { name: 'Old Wreck', kind: 'data', amount: 40, angle: 4.0, dist: 36 },
    ],
  },
  {
    name: 'Halcyon', orbit: 180, angle0: 4.1, speed: 0.011, size: 36,
    color: '#5aa9e6', dark: '#2a567f',
    sites: [
      { name: 'Ice Vents', kind: 'fuel', amount: 30, angle: 2.2, dist: 46 },
      { name: 'Deep Trench', kind: 'data', amount: 35, angle: 5.0, dist: 46 },
    ],
  },
  {
    name: 'Umbra', orbit: 225, angle0: 1.2, speed: 0.009, size: 24,
    color: '#9b7ede', dark: '#4d3a78',
    sites: [
      { name: 'Shadow Crater', kind: 'ore', amount: 45, angle: 0.8, dist: 34 },
      { name: 'Silent Monolith', kind: 'data', amount: 50, angle: 3.5, dist: 34 },
    ],
  },
  {
    name: 'Solace', orbit: 265, angle0: 5.3, speed: 0.007, size: 28,
    color: '#4cc2b0', dark: '#27685e',
    sites: [
      { name: 'Coral Shallows', kind: 'ore', amount: 30, angle: 1.9, dist: 38 },
      { name: 'Tide Pools', kind: 'fuel', amount: 30, angle: 4.4, dist: 38 },
    ],
  },
  {
    name: 'Meridian', orbit: 305, angle0: 3.0, speed: 0.0055, size: 34,
    color: '#d95f4b', dark: '#7a2e22',
    sites: [
      { name: 'Dust Dunes', kind: 'ore', amount: 40, angle: 2.8, dist: 44 },
      { name: 'Signal Array', kind: 'data', amount: 45, angle: 0.3, dist: 44 },
    ],
  },
];

export const ASTEROIDS = {
  count: 14,
  orbitMin: 210, // ring of drifting rock in the outer system
  orbitMax: 340,
  sizeMin: 8,
  sizeMax: 16,
  speedMin: 0.004, // radians per second
  speedMax: 0.01,
};

// The survey is complete when every world is scanned and at least this many sites are harvested.
export const WIN_SITES = 8;

/** How many log lines the panel shows; the world keeps more than it shows. */
export const LOG_SHOWN = 5;

export const PALETTE = {
  backdrop: '#05070f',
  panel: '#0d1322',
  panelEdge: '#232c42',
  text: '#e8ecf2',
  muted: '#8b93a3',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#e5534b',
  ore: '#f2c94c',
  data: '#b388ff',
  ship: '#e8ecf2',
  shipFin: '#4cc2b0',
  flame: '#ff9a3c',
  star: '#ffd98a',
  starCore: '#fff6d8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';

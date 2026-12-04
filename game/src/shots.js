// The screenshot scenes behind ?shot=orbit|survey|harvest|complete. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by the same
// click-to-fly autopilot the player uses, so the frame is what a short game really looks
// like and the same seed always gives the same frame. Holding E whenever the world offers
// an interaction (world.prompt() says so) is what scans, harvests and refuels.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

/** The longest any one scene may run, in simulated seconds. */
const SCENE_CAP_SECONDS = 600;

/** Run the world forward while `decide` returns an input; stop when it returns null. */
function drive(world, maxSteps, decide) {
  for (let index = 0; index < maxSteps; index += 1) {
    const input = decide(world.state);
    if (input === null) return;
    world.step(STEP, input);
  }
}

/** The input the autopilot uses this tick: fly at `target`, hold E when offered. */
function autoInput(world, target) {
  return {
    thrust: { x: 0, y: 0 },
    use: world.prompt() !== null,
    nav: target === null ? null : { x: target.x, y: target.y },
  };
}

/**
 * A point `dist` from `body`, on the side the ship is already on — so the ship stops
 * at a respectful distance instead of flying into the thing it came to look at.
 */
function standoff(state, body, dist) {
  const dx = state.ship.x - body.x;
  const dy = state.ship.y - body.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: body.x + (dx / d) * dist, y: body.y + (dy / d) * dist };
}

/** Fly at a live target until `done` says stop. */
function flyTo(world, getTarget, done, capSeconds) {
  const cap = Math.floor((capSeconds || SCENE_CAP_SECONDS) / STEP);
  drive(world, cap, (state) => {
    if (state.mission.status !== 'flying') return null;
    if (done(state)) return null;
    const target = getTarget(state);
    return autoInput(world, target);
  });
}

function planetByName(state, name) {
  return state.planets.find((planet) => planet.name === name);
}

function siteByName(state, planetName, siteName) {
  const planet = planetByName(state, planetName);
  return planet.sites.find((site) => site.name === siteName);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Unknown names stage the orbit scene, the cover.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'survey') {
    // Mid-scan at Halcyon: the scan ring and its progress show, the sites not yet revealed.
    const halcyon = planetByName(state, 'Halcyon');
    flyTo(world, (s) => standoff(s, planetByName(s, 'Halcyon'), 65), (s) => {
      const channel = s.channel;
      return channel !== null && channel.kind === 'scan' && channel.progress / channel.needed >= 0.55;
    }, 150);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'harvest') {
    // Vireo scanned, its first site harvested, the second mid-harvest: the log already
    // holds two discoveries and the resource figures have started to grow.
    flyTo(world, (s) => standoff(s, planetByName(s, 'Vireo'), 65), (s) => planetByName(s, 'Vireo').scanned, 150);
    flyTo(world, (s) => siteByName(s, 'Vireo', 'Verdant Flats'), (s) => siteByName(s, 'Vireo', 'Verdant Flats').depleted, 120);
    flyTo(world, (s) => siteByName(s, 'Vireo', 'Spore Caves'), (s) => {
      const channel = s.channel;
      return channel !== null && channel.kind === 'collect' && channel.progress / channel.needed >= 0.55;
    }, 120);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'complete') {
    // The whole survey, played through: every world scanned, every site harvested,
    // refuelling at the relay whenever the tank runs low. Ends on the win screen.
    const order = ['Vireo', 'Kestrel', 'Halcyon', 'Umbra', 'Solace', 'Meridian'];
    for (const planetName of order) {
      flyTo(world, (s) => standoff(s, planetByName(s, planetName), 65), (s) => planetByName(s, planetName).scanned, 150);
      const planet = planetByName(state, planetName);
      for (const site of planet.sites) {
        flyTo(world, (s) => siteByName(s, planetName, site.name), (s) => siteByName(s, planetName, site.name).depleted, 120);
      }
      // Top up before the next leg when the tank is low.
      if (state.ship.fuel < 35 && state.mission.status === 'flying') {
        flyTo(world, (s) => standoff(s, s.station, 25), (s) => s.ship.fuel >= 99, 150);
      }
      if (state.mission.status !== 'flying') break;
    }
    if (state.mission.status === 'complete') return { screen: SCREEN_WIN, best: state.mission.score };
    return { screen: state.mission.status === 'flying' ? SCREEN_PLAY : SCREEN_OVER, best: state.mission.score };
  }

  // 'orbit' (the cover) and anything else: fly out, scan Kestrel, harvest one of its
  // sites, then set course for Halcyon — the ship mid-system, the log already telling
  // a story, the figures already moving.
  flyTo(world, (s) => standoff(s, planetByName(s, 'Kestrel'), 65), (s) => planetByName(s, 'Kestrel').scanned, 150);
  flyTo(world, (s) => siteByName(s, 'Kestrel', 'Ember Ridges'), (s) => siteByName(s, 'Kestrel', 'Ember Ridges').depleted, 120);
  const halcyon = planetByName(state, 'Halcyon');
  const started = state.mission.elapsed;
  drive(world, Math.floor(4 / STEP), (s) => {
    if (s.mission.status !== 'flying') return null;
    if (s.mission.elapsed - started >= 4) return null;
    // Hold off at viewing distance: flying into the planet's disc would hide the ship.
    return autoInput(world, standoff(s, planetByName(s, 'Halcyon'), 85));
  });
  return { screen: SCREEN_PLAY, best: 0 };
}

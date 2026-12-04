// Starlight Survey — the simulation. Pure rules, no drawing and no browser in it: the
// ship, the orbiting worlds, the drifting rocks, the scan/harvest/refuel channels, the
// mission log and the win/lose calls. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens
// or sound. The only randomness is the generator handed to createWorld, so a fixed seed
// always builds the same system and the same run.
import {
  FIELD,
  STAR,
  STEP,
  SHIP,
  STATION,
  PLANETS,
  ASTEROIDS,
  WIN_SITES,
} from './config.js';

// Event bits (combine with |, test with &).
export const EVENT_SCAN = 1;
export const EVENT_COLLECT = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_LOG = 32;
export const EVENT_FUEL_WARN = 64;

// Tuning that lives here rather than in config: the shape of the flight model and the
// autopilot, not the numbers a designer would tune.
const TAU = Math.PI * 2;
const LOG_LIMIT = 40; // keep the mission log short
const STAR_COUNT = 140; // background stars (renderer decoration only)
const ROCK_VERTS = 6; // silhouette points per asteroid
const EDGE_MARGIN = 16; // soft wall inset from the field border
const EDGE_BOUNCE = 0.5; // velocity kept (and flipped) at a wall
const DOCK_OFFSET = 60; // spawn distance to the right of the station
const TURN_SPEED = 20; // below this speed the heading is held
const NAV_GAIN = 1.2; // click-to-fly proportional gain
const NAV_SPEED_FACTOR = 0.7; // autopilot cruises at 70% of max speed
const NAV_ACCEL_FACTOR = 0.9; // autopilot thrust authority
const NAV_ARRIVE = 12; // "arrived" radius for a nav target
const NAV_STEER_EPS = 1; // ignore tiny autopilot corrections
const KNOCKBACK = 180; // impulse away from an asteroid hit
const REFUEL_FULL = 0.98; // do not offer refuelling above this fraction
const WIN_BONUS = 500;
const DRIFT_STRAND_SPEED = 20; // still moving this fast, a fuel-empty ship may yet reach the relay

/** Shared, never-mutated fallbacks so step() need not allocate. */
const ZERO_THRUST = { x: 0, y: 0 };
const IDLE_INPUT = { thrust: ZERO_THRUST, use: false, nav: null };

function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Distance between two point-like objects ({x, y}). */
function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/** Random float in [lo, hi) using the injected generator. */
function span(random, lo, hi) {
  return lo + random() * (hi - lo);
}

/** Position on a circular orbit around the star. */
function orbitX(orbit, angle) {
  return STAR.x + orbit * Math.cos(angle);
}
function orbitY(orbit, angle) {
  return STAR.y + orbit * Math.sin(angle);
}

// How long each channel takes, and how far it may stretch.
function channelTime(kind) {
  if (kind === 'scan') return SHIP.scanTime;
  if (kind === 'collect') return SHIP.collectTime;
  return SHIP.refuelTime;
}

function channelRange(kind) {
  if (kind === 'scan') return SHIP.scanRange;
  if (kind === 'collect') return SHIP.collectRange;
  return SHIP.refuelRange;
}

/**
 * Nearest thing the ship can currently interact with, compared by raw distance:
 * (a) an unharvested site on an already-scanned planet, within collectRange;
 * (b) an unscanned planet, within scanRange;
 * (c) the station, within refuelRange, when the tanks are not already full.
 * Returns {kind, target, dist} or null. Used by both step() and prompt(), so the
 * on-screen hint always matches what pressing E would actually do.
 */
export function nearestCandidate(state) {
  if (state.mission.status !== 'flying') return null;

  const ship = state.ship;
  let bestKind = null;
  let bestTarget = null;
  let bestDist = Infinity;

  for (let i = 0; i < state.planets.length; i++) {
    const planet = state.planets[i];
    if (!planet.scanned) continue;
    for (let j = 0; j < planet.sites.length; j++) {
      const site = planet.sites[j];
      if (site.depleted) continue;
      const d = distance(ship, site);
      if (d <= SHIP.collectRange && d < bestDist) {
        bestDist = d;
        bestKind = 'collect';
        bestTarget = site;
      }
    }
  }

  for (let i = 0; i < state.planets.length; i++) {
    const planet = state.planets[i];
    if (planet.scanned) continue;
    const d = distance(ship, planet);
    if (d <= SHIP.scanRange && d < bestDist) {
      bestDist = d;
      bestKind = 'scan';
      bestTarget = planet;
    }
  }

  if (ship.fuel < SHIP.fuelMax * REFUEL_FULL) {
    const d = distance(ship, state.station);
    if (d <= SHIP.refuelRange && d < bestDist) {
      bestDist = d;
      bestKind = 'refuel';
      bestTarget = state.station;
    }
  }

  if (!bestKind) return null;
  return { kind: bestKind, target: bestTarget, dist: bestDist };
}

/**
 * Build the simulation.
 * @param {() => number} random seeded generator in [0, 1)
 * @returns {{state: object, reset: Function, step: Function, prompt: Function}}
 */
export function createWorld(random) {
  // The state object identity is stable for the lifetime of the world: reset()
  // refills it in place so holders of `world.state` stay valid.
  const state = {
    ship: null,
    planets: [],
    station: { angle: 0, x: 0, y: 0 },
    asteroids: [],
    resources: { ore: 0, data: 0 },
    log: [],
    channel: null,
    mission: {
      scanned: 0,
      harvested: 0,
      status: 'flying',
      elapsed: 0,
      score: 0,
    },
    stars: [],
  };

  /** Append a timestamped line, dropping the oldest beyond LOG_LIMIT. */
  function addLog(text) {
    state.log.push({ t: state.mission.elapsed, text });
    while (state.log.length > LOG_LIMIT) state.log.shift();
  }

  /** (Re)generate every mutable part of the world from the seeded random(). */
  function reset() {
    // Station first: the ship spawns beside it.
    const station = state.station;
    station.angle = STATION.angle0;
    station.x = orbitX(STATION.orbit, station.angle);
    station.y = orbitY(STATION.orbit, station.angle);

    // Ship: docked just outside the relay, nose pointing outward from the star.
    const startX = station.x + DOCK_OFFSET;
    const startY = station.y;
    state.ship = {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      angle: Math.atan2(startY - STAR.y, startX - STAR.x),
      fuel: SHIP.fuelMax,
      hull: SHIP.hullMax,
      invulnerable: 0,
      reserveUsed: false,
      thrusting: false,
    };

    // Planets and their survey sites.
    state.planets = PLANETS.map((def) => {
      const planet = {
        ...def,
        angle: def.angle0,
        x: orbitX(def.orbit, def.angle0),
        y: orbitY(def.orbit, def.angle0),
        scanned: false,
        sites: def.sites.map((siteDef) => ({
          ...siteDef,
          x: 0,
          y: 0,
          depleted: false,
        })),
      };
      placeSites(planet);
      return planet;
    });

    // Asteroid belt.
    state.asteroids = [];
    for (let i = 0; i < ASTEROIDS.count; i++) {
      const rock = {
        orbit: span(random, ASTEROIDS.orbitMin, ASTEROIDS.orbitMax),
        angle: random() * TAU,
        speed: span(random, ASTEROIDS.speedMin, ASTEROIDS.speedMax),
        size: span(random, ASTEROIDS.sizeMin, ASTEROIDS.sizeMax),
        verts: [],
        x: 0,
        y: 0,
      };
      // A lumpy hexagon: evenly spread angles, jittered radii.
      for (let v = 0; v < ROCK_VERTS; v++) {
        rock.verts.push({
          a: (v / ROCK_VERTS) * TAU,
          r: span(random, 0.7, 1.3),
        });
      }
      rock.x = orbitX(rock.orbit, rock.angle);
      rock.y = orbitY(rock.orbit, rock.angle);
      state.asteroids.push(rock);
    }

    // Background starfield (renderer decoration, never simulated).
    state.stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      state.stars.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        r: span(random, 0.5, 1.8),
        tw: random() * TAU,
      });
    }

    state.resources.ore = 0;
    state.resources.data = 0;
    state.channel = null;

    const mission = state.mission;
    mission.scanned = 0;
    mission.harvested = 0;
    mission.status = 'flying';
    mission.elapsed = 0;
    mission.score = 0;

    state.log.length = 0;
    addLog(`Survey launched from ${STATION.name}`);
    addLog(`Chart ${PLANETS.length} worlds, harvest ${WIN_SITES} sites to complete the survey`);
  }

  /** Recompute a planet's site positions from its current orbital angle. */
  function placeSites(planet) {
    for (let j = 0; j < planet.sites.length; j++) {
      const site = planet.sites[j];
      const a = site.angle + planet.angle;
      site.x = planet.x + site.dist * Math.cos(a);
      site.y = planet.y + site.dist * Math.sin(a);
    }
  }

  /** Advance every orbiting body (planets, sites, relay, rocks). */
  function moveSystem(dt) {
    for (let i = 0; i < state.planets.length; i++) {
      const planet = state.planets[i];
      planet.angle += planet.speed * dt;
      planet.x = orbitX(planet.orbit, planet.angle);
      planet.y = orbitY(planet.orbit, planet.angle);
      placeSites(planet);
    }

    const station = state.station;
    station.angle += STATION.speed * dt;
    station.x = orbitX(STATION.orbit, station.angle);
    station.y = orbitY(STATION.orbit, station.angle);

    for (let i = 0; i < state.asteroids.length; i++) {
      const rock = state.asteroids[i];
      rock.angle += rock.speed * dt;
      rock.x = orbitX(rock.orbit, rock.angle);
      rock.y = orbitY(rock.orbit, rock.angle);
    }
  }

  /**
   * Steering, fuel burn, drag, speed clamp, integration, walls, heading.
   * Manual keys win over the click-to-fly autopilot. An empty tank means no
   * thrust at all — the ship coasts on whatever velocity it already has.
   * (The caller passes a fresh input object each tick; the autopilot clears its
   * nav field on arrival, which the caller reads back to drop the waypoint.)
   */
  function steerShip(dt, input) {
    const ship = state.ship;
    const thrust = input.thrust || ZERO_THRUST;
    const tx = thrust.x;
    const ty = thrust.y;
    const mag = Math.hypot(tx, ty);
    const hasFuel = ship.fuel > 0;
    let burn = 0;

    ship.thrusting = false;

    if (mag > 1e-6 && hasFuel) {
      // Manual flight: full authority along the (normalised) key direction.
      // A diagonal press is no stronger than a straight one, so it burns the
      // same fuel — the burn follows the thrust, not the key vector's length.
      ship.vx += (tx / mag) * SHIP.accel * dt;
      ship.vy += (ty / mag) * SHIP.accel * dt;
      burn = SHIP.fuelBurn * dt;
      ship.thrusting = true;
    } else if (input.nav && hasFuel) {
      // Autopilot: aim for a velocity proportional to the remaining offset.
      const dx = input.nav.x - ship.x;
      const dy = input.nav.y - ship.y;
      let dvx = dx * NAV_GAIN;
      let dvy = dy * NAV_GAIN;

      const desired = Math.hypot(dvx, dvy);
      const cap = SHIP.maxSpeed * NAV_SPEED_FACTOR;
      if (desired > cap) {
        const k = cap / desired;
        dvx *= k;
        dvy *= k;
      }

      const sx = dvx - ship.vx;
      const sy = dvy - ship.vy;
      const steer = Math.hypot(sx, sy);
      if (steer > NAV_STEER_EPS) {
        // Never ask for more than the frame can absorb, nor than the engine has.
        const applied = Math.min(SHIP.accel * NAV_ACCEL_FACTOR, steer / dt);
        ship.vx += (sx / steer) * applied * dt;
        ship.vy += (sy / steer) * applied * dt;
        burn = SHIP.fuelBurn * dt * (applied / SHIP.accel);
        ship.thrusting = true;
      }

      if (Math.hypot(dx, dy) < NAV_ARRIVE) input.nav = null;
    }

    if (burn > 0) ship.fuel = Math.max(0, ship.fuel - burn);

    // Exponential drag keeps coasting smooth and frame-rate independent.
    const damp = Math.exp(-SHIP.drag * dt);
    ship.vx *= damp;
    ship.vy *= damp;

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      const k = SHIP.maxSpeed / speed;
      ship.vx *= k;
      ship.vy *= k;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Soft walls: clamp inside the margin and reflect the inward component.
    const maxX = FIELD.width - EDGE_MARGIN;
    const maxY = FIELD.height - EDGE_MARGIN;
    if (ship.x < EDGE_MARGIN) {
      ship.x = EDGE_MARGIN;
      if (ship.vx < 0) ship.vx = -ship.vx * EDGE_BOUNCE;
    } else if (ship.x > maxX) {
      ship.x = maxX;
      if (ship.vx > 0) ship.vx = -ship.vx * EDGE_BOUNCE;
    }
    if (ship.y < EDGE_MARGIN) {
      ship.y = EDGE_MARGIN;
      if (ship.vy < 0) ship.vy = -ship.vy * EDGE_BOUNCE;
    } else if (ship.y > maxY) {
      ship.y = maxY;
      if (ship.vy > 0) ship.vy = -ship.vy * EDGE_BOUNCE;
    }

    // Face the direction of travel, but hold the heading when nearly still.
    if (Math.hypot(ship.vx, ship.vy) > TURN_SPEED) {
      ship.angle = Math.atan2(ship.vy, ship.vx);
    }
  }

  /** Finish a channel: apply its effect, log it, return the event bits. */
  function completeChannel(channel) {
    const target = channel.target;

    if (channel.kind === 'scan') {
      target.scanned = true;
      state.mission.scanned++;
      state.resources.data += SHIP.scanData;
      addLog(`Scanned ${target.name} — ${target.sites.length} sites found`);
      return EVENT_SCAN | EVENT_LOG;
    }

    if (channel.kind === 'collect') {
      target.depleted = true;
      state.mission.harvested++;
      if (target.kind === 'fuel') {
        state.ship.fuel = Math.min(SHIP.fuelMax, state.ship.fuel + target.amount);
      } else {
        state.resources[target.kind] += target.amount;
      }
      addLog(`Harvested ${target.name} — +${target.amount} ${target.kind.toUpperCase()}`);
      return EVENT_COLLECT | EVENT_LOG;
    }

    // refuel
    state.ship.fuel = SHIP.fuelMax;
    addLog(`Refuelled at ${STATION.name}`);
    return EVENT_LOG;
  }

  /** Start, advance, cancel or finish the hold-E interaction. */
  function updateChannel(dt, input) {
    if (!state.channel && input.use) {
      const candidate = nearestCandidate(state);
      if (candidate) {
        state.channel = {
          kind: candidate.kind,
          target: candidate.target,
          progress: 0,
          needed: channelTime(candidate.kind),
        };
      }
    }

    const channel = state.channel;
    if (!channel) return 0;

    // The target keeps orbiting, so re-measure the leash every tick.
    const inRange = distance(state.ship, channel.target) <= channelRange(channel.kind);
    if (!input.use || !inRange) {
      state.channel = null;
      return 0;
    }

    channel.progress += dt;
    if (channel.progress >= channel.needed) {
      const events = completeChannel(channel);
      state.channel = null;
      return events;
    }
    return 0;
  }

  /** Asteroid impacts, knockback and invulnerability decay. */
  function updateCollisions(dt) {
    const ship = state.ship;
    let events = 0;

    if (state.mission.status === 'flying' && ship.invulnerable === 0) {
      for (let i = 0; i < state.asteroids.length; i++) {
        const rock = state.asteroids[i];
        const dx = ship.x - rock.x;
        const dy = ship.y - rock.y;
        const d = Math.hypot(dx, dy);
        if (d >= rock.size + SHIP.radius) continue;

        ship.hull -= SHIP.hullHit;
        ship.invulnerable = SHIP.invulnerable;

        // Push clear of the rock; degenerate overlap falls back to +x.
        const nx = d > 1e-6 ? dx / d : 1;
        const ny = d > 1e-6 ? dy / d : 0;
        ship.vx += nx * KNOCKBACK;
        ship.vy += ny * KNOCKBACK;

        addLog('Hull breach — asteroid impact');
        events |= EVENT_HIT | EVENT_LOG;

        if (ship.hull <= 0) {
          ship.hull = 0;
          state.mission.status = 'lost';
          addLog('Ship lost — hull destroyed');
          events |= EVENT_OVER;
        }
        break; // one hit per tick, then sit out the invulnerability window
      }
    }

    ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    return events;
  }

  /** Live score and the mission-complete test. */
  function updateMission() {
    const mission = state.mission;
    if (mission.status !== 'flying') return 0;

    mission.score =
      state.resources.ore +
      state.resources.data * 2 +
      Math.floor(state.ship.fuel / 2);

    if (mission.scanned === PLANETS.length && mission.harvested >= WIN_SITES) {
      mission.status = 'complete';
      mission.score += WIN_BONUS;
      addLog('Survey complete — all worlds charted');
      return EVENT_WIN | EVENT_LOG;
    }
    return 0;
  }

  /**
   * Advance the world by `dt` seconds.
   * @param {number} dt seconds elapsed (defaults to the fixed config step)
   * @param {{thrust:{x:number,y:number}, use:boolean, nav:{x:number,y:number}|null}} input
   * @returns {number} bitmask of EVENT_* flags raised this tick
   */
  function step(dt = STEP, input = IDLE_INPUT) {
    const ship = state.ship;
    const mission = state.mission;
    let events = 0;

    // 1. mission clock
    if (mission.status === 'flying') mission.elapsed += dt;

    // 2. orbital motion
    moveSystem(dt);

    // 3. flight model
    steerShip(dt, input);

    // 4. fuel starvation: one emergency reserve, then the long drift. A ship
    // still moving fast enough may yet coast into the relay, so stranding waits
    // until it has nearly stopped.
    if (ship.fuel <= 0 && mission.status === 'flying') {
      if (!ship.reserveUsed) {
        ship.reserveUsed = true;
        ship.fuel = SHIP.reserveFuel;
        addLog(`Emergency reserve engaged — ${SHIP.reserveFuel} fuel`);
        return EVENT_FUEL_WARN | EVENT_LOG;
      }
      const speed = Math.hypot(ship.vx, ship.vy);
      if (distance(ship, state.station) > SHIP.refuelRange && speed < DRIFT_STRAND_SPEED) {
        mission.status = 'stranded';
        addLog('Stranded — out of fuel, adrift');
        return EVENT_OVER;
      }
      // Inside relay range, or still coasting toward it: the player can still
      // hold E to top up (step 5), so the run continues.
    }

    // 5. interaction channel
    if (mission.status === 'flying') {
      events |= updateChannel(dt, input);
    }

    // 6. collisions
    events |= updateCollisions(dt);

    // 7. scoring / victory
    events |= updateMission();

    return events;
  }

  /**
   * Current interaction hint for the HUD.
   * @returns {{text: string, frac: number}|null} `frac` is channel progress 0..1
   */
  function prompt() {
    const channel = state.channel;
    if (channel) {
      const frac = clamp(channel.progress / channel.needed, 0, 1);
      if (channel.kind === 'scan') {
        return { text: `Scanning ${channel.target.name}…`, frac };
      }
      if (channel.kind === 'collect') {
        return { text: `Harvesting ${channel.target.name}…`, frac };
      }
      return { text: 'Refuelling…', frac };
    }

    const candidate = nearestCandidate(state);
    if (!candidate) return null;
    if (candidate.kind === 'scan') {
      return { text: `Hold E to scan ${candidate.target.name}`, frac: 0 };
    }
    if (candidate.kind === 'collect') {
      return { text: `Hold E to harvest ${candidate.target.name}`, frac: 0 };
    }
    return { text: 'Hold E to refuel', frac: 0 };
  }

  reset();

  return { state, reset, step, prompt };
}

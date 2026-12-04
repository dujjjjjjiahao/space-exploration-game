// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is canvas-drawn (no image assets), so the game needs no files beyond
// its scripts. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { FIELD, FONT, LOG_SHOWN, PALETTE, STAR } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 620, top: 150, line: 32, bottom: 76 };
const LOG = { x: 996, y: 64, width: 260, row: 34, head: 30 };
const KIND_COLOR = { ore: '#f2c94c', fuel: '#4fc3f7', data: '#b388ff' };
const KIND_LABEL = { ore: 'ORE', fuel: 'FUEL', data: 'DATA' };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const oreLabel = cachedLabel('ORE ');
  const dataLabel = cachedLabel('DATA ');
  const scoreLabel = cachedLabel('SCORE ');
  const timeLabel = cachedLabel('');
  const worldsLabel = cachedLabel('WORLDS ');
  const sitesLabel = cachedLabel('SITES ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, frac, color, track) {
    context.fillStyle = track;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, width * Math.min(1, Math.max(0, frac))), height);
  }

  function drawBackdrop(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, '#070b18');
    gradient.addColorStop(1, '#05070f');
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Two faint nebulae, fixed in the field so the backdrop never changes.
    const nebulae = [
      { x: 240, y: 150, r: 220, color: 'rgba(120, 80, 180, 0.10)' },
      { x: 1060, y: 560, r: 260, color: 'rgba(40, 140, 160, 0.09)' },
    ];
    for (const nebula of nebulae) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }

    // The starfield, twinkling gently on the mission clock.
    const elapsed = state.mission.elapsed;
    for (const star of state.stars) {
      const alpha = 0.45 + 0.4 * Math.sin(elapsed * 1.5 + star.tw);
      context.globalAlpha = Math.max(0.1, Math.min(1, alpha));
      context.fillStyle = '#dfe6f2';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawStar() {
    const glow = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3);
    glow.addColorStop(0, 'rgba(255, 217, 138, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 180, 90, 0.18)');
    glow.addColorStop(1, 'rgba(255, 180, 90, 0)');
    context.fillStyle = glow;
    context.fillRect(STAR.x - STAR.radius * 3, STAR.y - STAR.radius * 3, STAR.radius * 6, STAR.radius * 6);

    const body = context.createRadialGradient(
      STAR.x - STAR.radius * 0.25, STAR.y - STAR.radius * 0.25, 2,
      STAR.x, STAR.y, STAR.radius,
    );
    body.addColorStop(0, PALETTE.starCore);
    body.addColorStop(1, PALETTE.star);
    context.fillStyle = body;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawOrbits(state) {
    context.strokeStyle = 'rgba(139, 147, 163, 0.22)';
    context.lineWidth = 1;
    context.setLineDash([3, 7]);
    for (const planet of state.planets) {
      context.beginPath();
      context.arc(STAR.x, STAR.y, planet.orbit, 0, Math.PI * 2);
      context.stroke();
    }
    context.setLineDash([]);
  }

  function drawStation(state) {
    const station = state.station;
    const pulse = 0.5 + 0.5 * Math.sin(state.mission.elapsed * 3);
    context.strokeStyle = '#c8cfdb';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(station.x, station.y, 14, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(station.x, station.y, 5, 0, Math.PI * 2);
    context.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      context.beginPath();
      context.moveTo(station.x + Math.cos(a) * 5, station.y + Math.sin(a) * 5);
      context.lineTo(station.x + Math.cos(a) * 14, station.y + Math.sin(a) * 14);
      context.stroke();
    }
    context.globalAlpha = 0.4 + 0.6 * pulse;
    context.fillStyle = PALETTE.fuel;
    context.beginPath();
    context.arc(station.x, station.y - 18, 2.5, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    text('Haven Relay', station.x, station.y + 30, 13, PALETTE.muted, 'center');
  }

  function drawPlanet(planet) {
    const body = context.createRadialGradient(
      planet.x - planet.size * 0.3, planet.y - planet.size * 0.3, 2,
      planet.x, planet.y, planet.size,
    );
    body.addColorStop(0, planet.color);
    body.addColorStop(1, planet.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.size, 0, Math.PI * 2);
    context.fill();

    // Atmosphere rim and a couple of darker surface patches.
    context.strokeStyle = planet.color;
    context.globalAlpha = 0.45;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.size + 1.5, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
    context.fillStyle = planet.dark;
    context.beginPath();
    context.arc(planet.x - planet.size * 0.35, planet.y + planet.size * 0.2, planet.size * 0.28, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(planet.x + planet.size * 0.3, planet.y - planet.size * 0.35, planet.size * 0.2, 0, Math.PI * 2);
    context.fill();

    text(planet.name, planet.x, planet.y + planet.size + 18, 14, PALETTE.text, 'center');
    if (!planet.scanned) {
      text('?', planet.x, planet.y - planet.size - 10, 18, PALETTE.gold, 'center');
    }

    // Survey sites: diamonds in the resource colour, dimmed once harvested.
    if (planet.scanned) {
      for (const site of planet.sites) {
        context.save();
        context.translate(site.x, site.y);
        context.rotate(Math.PI / 4);
        if (site.depleted) {
          context.globalAlpha = 0.35;
          context.strokeStyle = KIND_COLOR[site.kind];
          context.lineWidth = 1.5;
          context.strokeRect(-5, -5, 10, 10);
        } else {
          context.fillStyle = KIND_COLOR[site.kind];
          context.fillRect(-6, -6, 12, 12);
        }
        context.restore();
        context.globalAlpha = 1;
      }
    }
  }

  function drawAsteroids(state) {
    context.fillStyle = '#6b6258';
    context.strokeStyle = '#4a443c';
    context.lineWidth = 1.5;
    for (const rock of state.asteroids) {
      context.beginPath();
      for (let i = 0; i < rock.verts.length; i++) {
        const v = rock.verts[i];
        const x = rock.x + Math.cos(v.a) * rock.size * v.r;
        const y = rock.y + Math.sin(v.a) * rock.size * v.r;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
    }
  }

  function drawShip(state, nav) {
    const ship = state.ship;
    // Navigation line to the click target, with a reticle at its end.
    if (nav) {
      context.strokeStyle = 'rgba(76, 194, 176, 0.55)';
      context.lineWidth = 1.5;
      context.setLineDash([5, 6]);
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(nav.x, nav.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = 'rgba(76, 194, 176, 0.9)';
      context.beginPath();
      context.arc(nav.x, nav.y, 8, 0, Math.PI * 2);
      context.stroke();
    }

    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    // Thrust flame, flickering on the mission clock; hidden while invulnerable blinks.
    const show = ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1;
    if (show) {
      if (ship.thrusting) {
        const flicker = 14 + 6 * Math.sin(state.mission.elapsed * 40);
        context.fillStyle = PALETTE.flame;
        context.beginPath();
        context.moveTo(-9, -5);
        context.lineTo(-9 - flicker, 0);
        context.lineTo(-9, 5);
        context.closePath();
        context.fill();
      }
      // The dart itself: a silhouette you know — white nose, teal fins, lit cockpit.
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(15, 0);
      context.lineTo(-9, -8);
      context.lineTo(-5, 0);
      context.lineTo(-9, 8);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.shipFin;
      context.beginPath();
      context.moveTo(-6, -8);
      context.lineTo(-13, -13);
      context.lineTo(-11, -4);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(-6, 8);
      context.lineTo(-13, 13);
      context.lineTo(-11, 4);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fuel;
      context.beginPath();
      context.arc(4, 0, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    // Scan / harvest / refuel: an expanding ring on the target and a progress arc.
    const channel = state.channel;
    if (channel) {
      const target = channel.target;
      const frac = Math.min(1, channel.progress / channel.needed);
      const ring = 18 + frac * 26;
      context.strokeStyle = KIND_COLOR[channel.kind === 'collect' ? target.kind : 'fuel'] || PALETTE.gold;
      context.globalAlpha = 0.9 - frac * 0.5;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(target.x, target.y, ring, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      context.strokeStyle = PALETTE.text;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(target.x, target.y, ring + 6, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state, promptInfo) {
    const ship = state.ship;
    const mission = state.mission;
    context.textBaseline = 'top';

    // Top-left: fuel and hull bars with their numbers.
    text('FUEL', 24, 18, 13, PALETTE.muted, 'left');
    bar(70, 20, 170, 12, ship.fuel / 100, ship.fuel < 25 ? PALETTE.hull : PALETTE.fuel, '#1c2436');
    text(fuelLabel(Math.floor(ship.fuel)), 248, 16, 15, PALETTE.text, 'left');
    text('HULL', 24, 40, 13, PALETTE.muted, 'left');
    bar(70, 42, 170, 12, ship.hull / 100, PALETTE.hull, '#1c2436');
    text(hullLabel(Math.floor(ship.hull)), 248, 38, 15, PALETTE.text, 'left');

    // Top-centre: the resource figures — what the run has earned so far.
    const centre = FIELD.width / 2;
    text(oreLabel(state.resources.ore), centre - 130, 16, 20, PALETTE.ore, 'left');
    text(dataLabel(state.resources.data), centre - 10, 16, 20, PALETTE.data, 'left');
    text(scoreLabel(mission.score), centre + 110, 16, 20, PALETTE.text, 'left');

    // Top-right: mission progress and the clock.
    text(worldsLabel(`${mission.scanned}/6`), FIELD.width - 250, 16, 15, PALETTE.text, 'left');
    text(sitesLabel(`${mission.harvested}/12`), FIELD.width - 150, 16, 15, PALETTE.text, 'left');
    text(timeLabel(formatTime(mission.elapsed)), FIELD.width - 24, 16, 15, PALETTE.text, 'right');

    drawLog(state);
    drawPrompt(promptInfo);
  }

  function drawLog(state) {
    context.fillStyle = 'rgba(13, 19, 34, 0.82)';
    context.fillRect(LOG.x, LOG.y, LOG.width, LOG.head + LOG_SHOWN * LOG.row + 10);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(LOG.x, LOG.y, LOG.width, LOG.head + LOG_SHOWN * LOG.row + 10);
    text('DISCOVERY LOG', LOG.x + 12, LOG.y + 8, 13, PALETTE.muted, 'left');
    context.textBaseline = 'top';
    const entries = state.log.slice(-LOG_SHOWN);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const y = LOG.y + LOG.head + i * LOG.row;
      text(formatTime(entry.t), LOG.x + 12, y, 13, PALETTE.muted, 'left');
      // Long entries wrap to a second line rather than being cut off mid-word:
      // the log is the record of the run, and a truncated line reads as a bug.
      const lines = wrapText(entry.text, LOG.width - 62);
      for (let l = 0; l < lines.length && l < 2; l++) {
        text(lines[l], LOG.x + 52, y + l * 15, 13, i === entries.length - 1 ? PALETTE.text : '#c3cad6', 'left');
      }
    }
  }

  /** Split `value` into lines that fit `maxWidth`, word by word; a single over-long
   * word is cut, which the game's short log lines never need. */
  function wrapText(value, maxWidth) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line === '' ? word : `${line} ${word}`;
      if (context.measureText(next).width <= maxWidth || line === '') {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line !== '') lines.push(line);
    return lines;
  }

  function drawPrompt(promptInfo) {
    // Bottom-centre: what E does here, with a progress bar while a channel runs.
    if (promptInfo) {
      text(promptInfo.text, FIELD.width / 2, FIELD.height - 52, 17, PALETTE.gold, 'center');
      if (promptInfo.frac > 0) {
        bar(FIELD.width / 2 - 90, FIELD.height - 28, 180, 8, promptInfo.frac, PALETTE.gold, '#1c2436');
      }
    } else {
      text('WASD / arrows to fly · E to scan & harvest · Click a planet to fly there · P pause · M mute',
        FIELD.width / 2, FIELD.height - 30, 13, PALETTE.muted, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13, 19, 34, 0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 20, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Chart six worlds. Harvest eight sites. Mind your fuel.',
    'Fly with WASD or arrows. Hold E to scan, harvest and refuel.',
    'Click a planet to fly there. The outer worlds pay best.',
    '',
  ];
  const PAUSED_LINES = ['The system will wait for you.'];
  const STAT_LINES = ['', '', '', ''];

  /** Paint one frame: the system, then the HUD or a panel for the screen. */
  function draw(state, screen, best, promptInfo, nav) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state);
    drawOrbits(state);
    drawStar();
    drawStation(state);
    for (const planet of state.planets) drawPlanet(planet);
    drawAsteroids(state);
    drawShip(state, nav);

    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = `Best ${best}`;
      drawPanel('STARLIGHT SURVEY', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state, promptInfo);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const reason = state.mission.status === 'stranded'
        ? 'Stranded — out of fuel, adrift'
        : 'Ship lost — hull destroyed';
      STAT_LINES[0] = reason;
      STAT_LINES[1] = `Worlds ${state.mission.scanned}/6 · Sites ${state.mission.harvested}/12`;
      STAT_LINES[2] = `ORE ${state.resources.ore} · DATA ${state.resources.data}`;
      STAT_LINES[3] = `Score ${state.mission.score} · Best ${best}`;
      drawPanel('Mission Failed', STAT_LINES, 'Press Space or click to fly again');
    } else if (screen === SCREEN_WIN) {
      STAT_LINES[0] = `Surveyed in ${formatTime(state.mission.elapsed)}`;
      STAT_LINES[1] = `Worlds ${state.mission.scanned}/6 · Sites ${state.mission.harvested}/12`;
      STAT_LINES[2] = `ORE ${state.resources.ore} · DATA ${state.resources.data} · Fuel ${Math.floor(state.ship.fuel)} left`;
      STAT_LINES[3] = `Score ${state.mission.score} · Best ${best}`;
      drawPanel('Survey Complete', STAT_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}

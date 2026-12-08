// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame
const GHOST_RELEASE_FPS = 60;

// Coloca los 4 power pellets (tile 4) en las esquinas del mapa, sustituyendo
// los dots existentes. No altera el total de coleccionables.
function placePowerPellets( grid ) {
  const corners = [
    { x: 1, y: 1 },
    { x: 26, y: 1 },
    { x: 1, y: 29 },
    { x: 26, y: 29 },
  ];

  for ( const cell of corners ) {
    if ( grid[ cell.y ][ cell.x ] === 2 ) grid[ cell.y ][ cell.x ] = 4;
  }
}

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;
  // Los pellets sustituyen dots existentes; despues de este paso se cuentan.
  placePowerPellets( grid );

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 || v === 4 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    frightFrames: 0,
    frightenedChain: 0,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      name: g.name,
      x: g.x,
      y: g.y,
      dir: g.dir || 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      releaseDelay: g.releaseDelay || 0,
      releaseRemaining: ( g.releaseDelay || 0 ) * GHOST_RELEASE_FPS,
      mode: 'normal',
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado por pared (1); la puerta (3) solo se permite al salir del pen
function isWall( grid, x, y, actor, fromY ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  if ( v === 3 && actor === 'ghost' ) {
    // Permitir cruzar la puerta solo desde dentro del pen (hacia arriba), no reingresar.
    return !( typeof fromY === 'number' && fromY > 12 );
  }
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor, y );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

// Al activarse el susto, los fantasmas normales ya liberados invierten direccion.
function invertReleasedGhosts( game ) {
  for ( const g of game.ghosts ) {
    if ( g.mode === 'normal' && g.releaseRemaining === 0 ) {
      g.dir = OPPOSITE[ g.dir ] || g.dir;
    }
  }
}

// El susto es global; un fantasma en modo ojos nunca esta asustado.
function isFrightened( game, g ) {
  return game.frightFrames > 0 && g.mode === 'normal';
}

// Fraccion de celda impar en pasos de 0.05. Aparece si el susto termina a mitad
// de celda; a velocidad 0.1 nunca volveria a alinear, asi que se completa a 0.05.
function hasOddHalfStepOffset( g ) {
  const odd = ( v ) => {
    const f = Math.abs( v - Math.round( v ) );
    const steps = Math.round( f / 0.05 );
    return Math.abs( f - steps * 0.05 ) < 1e-3 && steps % 2 === 1;
  };
  return odd( g.x ) || odd( g.y );
}

// Velocidad efectiva segun el modo. La base (g.speed) sigue siendo 0.1.
function ghostSpeed( game, g ) {
  if ( g.mode === 'eyes' ) return EYES_SPEED;
  if ( game.frightFrames > 0 || hasOddHalfStepOffset( g ) ) {
    return g.speed * FRIGHT_SPEED_FACTOR;
  }
  return g.speed;
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot o power pellet.
    const tile = grid[ p.y ][ p.x ];
    if ( tile === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    } else if ( tile === 4 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += POWER_PELLET_POINTS;
      game.dotsRemaining--;
      const alreadyFrightened = game.frightFrames > 0;
      game.frightFrames = FRIGHT_FRAMES;
      game.frightenedChain = 0;
      // Solo invertir direcciones al pasar de no asustado a asustado.
      if ( !alreadyFrightened ) invertReleasedGhosts( game );
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

function manhattan( ax, ay, bx, by ) {
  return Math.abs( ax - bx ) + Math.abs( ay - by );
}

function isInPen( g ) {
  const gx = Math.round( g.x );
  const gy = Math.round( g.y );
  return gx >= 11 && gx <= 16 && gy >= 13 && gy <= 15;
}

function ghostTarget( game, g ) {
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const pd = DIRS[ p.dir ] || DIRS.left;

  // Dentro del pen: salir por arriba hacia la puerta.
  if ( isInPen( g ) ) return { x: 13, y: 11 };

  if ( g.kind === 'blinky' ) return { x: px, y: py };

  if ( g.kind === 'pinky' ) {
    // 4 celdas por delante de Pac-Man (simplificado, sin overflow "up bug").
    return { x: px + pd.x * 4, y: py + pd.y * 4 };
  }

  if ( g.kind === 'inky' ) {
    const dist = manhattan( Math.round( g.x ), Math.round( g.y ), px, py );
    if ( dist > 8 ) return { x: px, y: py };
    return null; // modo aleatorio por cercania
  }

  if ( g.kind === 'clyde' ) {
    const dist = manhattan( Math.round( g.x ), Math.round( g.y ), px, py );
    if ( dist > 8 ) return { x: px, y: py };
    return { x: 1, y: 29 }; // esquina inferior-izquierda
  }

  return { x: px, y: py };
}

function chooseToward( choices, fromX, fromY, target ) {
  let best = choices[ 0 ];
  let bestDist = Infinity;
  for ( const dir of choices ) {
    const d = DIRS[ dir ];
    if ( !d ) continue;
    const nx = fromX + d.x;
    const ny = fromY + d.y;
    const dist = manhattan( nx, ny, target.x, target.y );
    if ( dist < bestDist ) {
      bestDist = dist;
      best = dir;
    }
  }
  return best;
}

function decideGhost( game, g ) {
  const grid = game.grid;

  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, 'ghost' )
  );
  // Sin salida (callejon): permitir el giro de 180.
  const choices = options.length ? options : [ '' + OPPOSITE[ g.dir ] ];

  // Asustado y fuera del pen: huida aleatoria. Dentro del pen sigue saliendo.
  if ( isFrightened( game, g ) && !isInPen( g ) ) {
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
    return;
  }

  const target = ghostTarget( game, g );

  if ( !target ) {
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
    return;
  }
  g.dir = chooseToward( choices, g.x, g.y, target );
}

// Avanza hasta `step` sin cruzar el centro de la celda, para que cada cruce
// quede alineado (lo necesitan las decisiones de direccion de los ojos).
function stepCellClamped( value, dir, step ) {
  if ( !dir ) return value;
  const nextCell = dir > 0 ? Math.floor( value ) + 1 : Math.ceil( value ) - 1;
  const moved = value + dir * step;
  if ( ( dir > 0 && moved > nextCell ) || ( dir < 0 && moved < nextCell ) ) {
    return nextCell;
  }
  return moved;
}

// Modo ojos: ignora paredes y puerta y avanza hacia PEN_CENTER por el eje con
// mayor distancia Manhattan, decidido en cada celda alineada.
function moveEyes( game, g ) {
  const width = game.grid[ 0 ].length;
  const axis = DIRS[ g.dir ] || { x: 0, y: 0 };

  // Defensivo: el eje perpendicular debe ser entero. Si no lo fuera (estado que
  // no produce el movimiento normal), se corrige para no quedar desalineado.
  if ( axis.x === 0 && !aligned( g.x ) ) g.x = Math.round( g.x );
  if ( axis.y === 0 && !aligned( g.y ) ) g.y = Math.round( g.y );

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );

    // Al entrar en el pen vuelve a normal y espera ~1 s antes de salir.
    if ( isInPen( g ) ) {
      g.mode = 'normal';
      g.releaseRemaining = GHOST_RELEASE_FPS;
      return;
    }

    const dx = PEN_CENTER.x - g.x;
    const dy = PEN_CENTER.y - g.y;
    if ( Math.abs( dx ) >= Math.abs( dy ) ) {
      g.dir = dx < 0 ? 'left' : 'right';
    } else {
      g.dir = dy < 0 ? 'up' : 'down';
    }
  }

  const d = DIRS[ g.dir ];
  g.x = stepCellClamped( g.x, d.x, EYES_SPEED );
  g.y = stepCellClamped( g.y, d.y, EYES_SPEED );
  wrapTunnel( g, width );
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  // Modo ojos: ruta directa al pen, sin paredes ni puerta ni colisiones.
  if ( g.mode === 'eyes' ) {
    moveEyes( game, g );
    return;
  }

  if ( g.releaseRemaining > 0 ) {
    g.releaseRemaining--;
    return;
  }

  const speed = ghostSpeed( game, g );

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * speed;
  g.y += d.y * speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  // Perder una vida termina el susto y corta la cadena; los pellets no reaparecen.
  game.frightFrames = 0;
  game.frightenedChain = 0;
  game.ghosts.forEach( ( g, i ) => {
    const start = GHOST_STARTS[ i ];
    g.x = start.x;
    g.y = start.y;
    g.dir = start.dir || 'up';
    g.releaseRemaining = ( start.releaseDelay || 0 ) * GHOST_RELEASE_FPS;
    g.mode = 'normal';
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  // El timer se descuenta antes de mover/colisionar: si llega a 0 en este frame,
  // la colision ya resta vida.
  if ( game.frightFrames > 0 ) game.frightFrames--;

  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    // Los ojos ni matan ni se pueden volver a comer.
    if ( g.mode === 'eyes' ) continue;
    if ( !collides( game.pacman, g ) ) continue;

    if ( isFrightened( game, g ) ) {
      // Cadena 200 / 400 / 800 / 1600 (tope 1600); el fantasma pasa a ojos.
      const points = Math.min(
        EATEN_GHOST_BASE_POINTS * Math.pow( 2, game.frightenedChain ),
        1600
      );
      game.score += points;
      game.frightenedChain++;
      g.mode = 'eyes';
      continue;
    }

    game.lives--;
    if ( game.lives <= 0 ) {
      game.state = 'lost';
      return;
    }
    resetPositions( game );
    break;
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;

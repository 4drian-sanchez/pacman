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

// Devuelve una celda aleatoria con el tile dado dentro del rectangulo, o null.
function randomCellWith( grid, x0, x1, y0, y1, tile ) {
  const cells = [];
  for ( let y = y0; y <= y1; y++ ) {
    for ( let x = x0; x <= x1; x++ ) {
      if ( grid[ y ][ x ] === tile ) cells.push( { x, y } );
    }
  }
  if ( !cells.length ) return null;
  return cells[ Math.floor( Math.random() * cells.length ) ];
}

// Coloca POWER_PELLET_COUNT pellets aleatorios (tile 4), uno por cuadrante,
// sustituyendo celdas que ya eran dot (2). No altera el total de coleccionables.
function placePowerPellets( grid ) {
  const H = grid.length;
  const W = grid[ 0 ].length;
  const midX = Math.ceil( W / 2 ); // 14
  const midY = Math.ceil( H / 2 ); // 16
  const quadrants = [
    [ 0, midX - 1, 0, midY - 1 ],
    [ midX, W - 1, 0, midY - 1 ],
    [ 0, midX - 1, midY, H - 1 ],
    [ midX, W - 1, midY, H - 1 ],
  ];

  for ( let i = 0; i < POWER_PELLET_COUNT; i++ ) {
    const q = quadrants[ i % quadrants.length ];
    let cell = randomCellWith( grid, q[ 0 ], q[ 1 ], q[ 2 ], q[ 3 ], 2 );
    // Cuadrante sin dots: usar cualquier dot restante para no romper el conteo.
    if ( !cell ) cell = randomCellWith( grid, 0, W - 1, 0, H - 1, 2 );
    if ( !cell ) break;
    grid[ cell.y ][ cell.x ] = 4;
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
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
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
  const target = ghostTarget( game, g );

  if ( !target ) {
    g.dir = choices[ Math.floor( Math.random() * choices.length ) ];
    return;
  }
  g.dir = chooseToward( choices, g.x, g.y, target );
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( g.releaseRemaining > 0 ) {
    g.releaseRemaining--;
    return;
  }

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    const start = GHOST_STARTS[ i ];
    g.x = start.x;
    g.y = start.y;
    g.dir = start.dir || 'up';
    g.releaseRemaining = ( start.releaseDelay || 0 ) * GHOST_RELEASE_FPS;
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;

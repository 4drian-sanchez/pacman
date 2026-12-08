// maze.js
// Laberinto 28x31 fiel a la geometria del nivel 1 de Pac-Man.
// Se escribe como 31 strings de 28 chars (legible) y se parsea a numeros.
// Codificacion de tiles:
//   0 vacio transitable · 1 pared · 2 dot · 3 puerta del pen · 4 power pellet
//   '#' pared(1) · '.' dot(2) · ' ' vacio transitable(0) · '-' puerta pen(3)
// El tile 4 no aparece en MAZE_STR: createGame() escribe los pellets solo en
// su copia mutable game.grid.
// Coordenadas: celda (x,y), origen arriba-izquierda. x in [0,27], y in [0,30].
// Simetrico respecto al eje vertical central (entre cols 13 y 14).

const MAZE_STR = [
  '############################', // 0  borde
  '#............##............#', // 1
  '#.####.#####.##.#####.####.#', // 2
  '#.####.#####.##.#####.####.#', // 3
  '#.####.#####.##.#####.####.#', // 4
  '#..........................#', // 5
  '#.####.##.########.##.####.#', // 6
  '#.####.##.########.##.####.#', // 7
  '#......##....##....##......#', // 8
  '######.#####.##.#####.######', // 9
  '######.#####.##.#####.######', // 10
  '######.##..........##.######', // 11
  '######.##.###--###.##.######', // 12  puerta pen cols 13-14
  '######.##.#      #.##.######', // 13  interior pen
  '          #      #          ', // 14  tunel (extremos abiertos) + pen
  '######.##.#      #.##.######', // 15  interior pen
  '######.##.########.##.######', // 16  fondo pen
  '######.##..........##.######', // 17
  '######.#####.##.#####.######', // 18
  '######.#####.##.#####.######', // 19
  '#............##............#', // 20
  '#.####.#####.##.#####.####.#', // 21
  '#.####.#####.##.#####.####.#', // 22
  '#...##................##...#', // 23  fila inicio Pacman (13,23)
  '###.##.##.########.##.##.###', // 24
  '###.##.##.########.##.##.###', // 25
  '#......##....##....##......#', // 26
  '#.##########.##.##########.#', // 27
  '#.##########.##.##########.#', // 28
  '#..........................#', // 29
  '############################', // 30  borde
];

function parseTile( ch ) {
  if ( ch === '#' ) return 1;
  if ( ch === '.' ) return 2;
  if ( ch === '-' ) return 3;
  return 0; // espacio = vacio transitable
}

// Matriz numerica pristina (no se muta; cada partida copia esto).
const MAZE = MAZE_STR.map( ( row ) => row.split( '' ).map( parseTile ) );

const TUNNEL_ROW = 14;
const PACMAN_START = { x: 13, y: 23 };
const GHOST_STARTS = [
  { name: 'blinky', kind: 'blinky', x: 13, y: 14, dir: 'up', releaseDelay: 0 }, // rojo
  { name: 'pinky',  kind: 'pinky',  x: 12, y: 14, dir: 'up', releaseDelay: 3 }, // rosa
  { name: 'inky',   kind: 'inky',   x: 14, y: 14, dir: 'up', releaseDelay: 6 }, // cian
  { name: 'clyde',  kind: 'clyde',  x: 15, y: 14, dir: 'up', releaseDelay: 9 }, // naranja
];

// Power pellets y estado asustado (SPEC 02). Se consumen desde game.js.
const POWER_PELLET_COUNT = 4;
const POWER_PELLET_POINTS = 50;
const FRIGHT_FRAMES = 7 * 60; // ~7 s a 60 fps
const FRIGHT_SPEED_FACTOR = 0.5; // 0.05 celda/frame
const EYES_SPEED = 0.2; // alinea cada 5 frames
const EATEN_GHOST_BASE_POINTS = 200; // cadena: x2 por fantasma
const PEN_CENTER = { x: 13, y: 14 };

window.MAZE = MAZE;
window.TUNNEL_ROW = TUNNEL_ROW;
window.PACMAN_START = PACMAN_START;
window.GHOST_STARTS = GHOST_STARTS;
window.POWER_PELLET_COUNT = POWER_PELLET_COUNT;
window.POWER_PELLET_POINTS = POWER_PELLET_POINTS;
window.FRIGHT_FRAMES = FRIGHT_FRAMES;
window.FRIGHT_SPEED_FACTOR = FRIGHT_SPEED_FACTOR;
window.EYES_SPEED = EYES_SPEED;
window.EATEN_GHOST_BASE_POINTS = EATEN_GHOST_BASE_POINTS;
window.PEN_CENTER = PEN_CENTER;

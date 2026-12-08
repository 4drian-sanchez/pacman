# SPEC 02 — Power pellets y fantasmas asustados

**Estado:** Aprobado  
**Depende de:** SPEC 01  
**Fecha:** 2026-12-08  
**Objetivo:** Añadir 4 power pellets fijos en las esquinas del mapa que dan 50 puntos, asustan a los fantasmas 7 s para poder comerlos con puntos en cadena y los envían como ojos de vuelta al pen.

## Alcance

### Incluye

- Nuevo tile `4` en `game.grid` para el power pellet, con el mismo `TILE` de 20 px.
- 4 power pellets por partida, colocados en las cuatro esquinas del mapa sobre celdas que ya tenían dot (`2`).
- El pellet sustituye al dot: no se añaden objetos extra ni cambia el total de puntos coleccionables.
- Comer un pellet suma 50 puntos, deja la celda en `0`, descuenta `dotsRemaining` y activa el estado asustado.
- Estado asustado de 7 s: los fantasmas activos invierten dirección al activarse, se dibujan azules, se mueven a mitad de velocidad y eligen dirección al azar en cada intersección.
- Sin parpadeo ni aviso visual al terminar el susto.
- Comer un fantasma asustado: no se pierde vida, suma puntos en cadena 200, 400, 800 y 1600, y el fantasma pasa a modo ojos.
- Modo ojos: se dibuja solo la mirada, ignora paredes y puerta, vuelve al pen, espera ~1 s y sale de nuevo como fantasma normal.
- Al perder una vida: termina el susto, todos los fantasmas (incluidos los ojos) vuelven al pen con sus timers y los pellets ya comidos no reaparecen.
- Al reiniciar: partida nueva con 4 pellets nuevos, score 0 y 3 vidas.
- Render de pellet grande, fantasma asustado y ojos sobre `game.grid` / `game.ghosts`, sin tocar el HUD actual.

### No incluye

- Parpadeo de aviso en los últimos segundos del susto.
- Indicadores nuevos en el HUD (contador de pellets o barra de tiempo de susto).
- Frutas, sonidos, niveles, oleadas scatter/chase o cambios de mapa.
- Reaparición de pellets comidos dentro de la misma partida.
- Cambios en la IA normal de los 4 fantasmas, en la velocidad base `0.1`, en el túnel o en la puerta.
- Persistencia, build, tests automatizados o migración a módulos ES.

## Modelo de datos

Sin persistencia. Todo el estado vive en memoria con el patrón de globals actual.

### Codificación de tiles (`src/js/maze.js`)

Se amplía la codificación fija existente:

| Valor | Significado       |
| ----- | ----------------- |
| `0`   | vacío transitable |
| `1`   | pared             |
| `2`   | dot               |
| `3`   | puerta del pen    |
| `4`   | power pellet      |

`MAZE` sigue siendo inmutable y no contiene `4`. Los pellets se escriben solo en la copia `game.grid` que crea `createGame()`.

Convención de puntos:

- Comer un dot (`2`): 10 puntos, como hoy.
- Comer un power pellet (`4`): 50 puntos.
- Comer un fantasma asustado: 200 × 2^cadena (200, 400, 800, 1600 como máximo).

### Constantes (`src/js/maze.js`)

```js
const POWER_PELLET_COUNT = 4;
const POWER_PELLET_POINTS = 50;
const FRIGHT_FRAMES = 7 * 60; // ~7 s a 60 fps
const FRIGHT_SPEED_FACTOR = 0.5; // 0.05 celda/frame
const EYES_SPEED = 0.2; // alinea cada 5 frames
const EATEN_GHOST_BASE_POINTS = 200; // cadena: x2 por fantasma
const PEN_CENTER = { x: 13, y: 14 };
```

`GHOST_RELEASE_FPS = 60` ya existe en `game.js` y se reutiliza para el timer del susto y la espera de los ojos.

### Estado de partida (`createGame()` en `src/js/game.js`)

```js
{
  state: 'start' | 'playing' | 'won' | 'lost',
  score, lives,
  dotsRemaining,      // cuenta dots (2) + power pellets (4) después de colocarlos
  grid,               // copia de MAZE con 4 celdas cambiadas de 2 a 4
  frightFrames: 0,    // frames de susto restantes
  frightenedChain: 0, // fantasmas comidos con el pellet actual (0..4)
  pacman: { /* sin cambios */ },
  ghosts: [ /* ver abajo */ ],
}
```

### Estado de fantasma (`createGame()` y `resetPositions()` en `src/js/game.js`)

```js
{
  name, kind, x, y, dir,          // como hoy
  speed: 0.1,                     // velocidad base; el modo decide la efectiva
  releaseDelay, releaseRemaining, // como hoy
  mode: 'normal' | 'eyes',        // nuevo
}
```

Velocidad efectiva por modo:

| Situación                                           | Velocidad | Alineación     |
| --------------------------------------------------- | --------- | -------------- |
| Normal                                              | `0.1`     | cada 10 frames |
| Asustado (`frightFrames > 0` y `mode === 'normal'`) | `0.05`    | cada 20 frames |
| Ojos (`mode === 'eyes'`)                            | `0.2`     | cada 5 frames  |

El estado asustado es global (`frightFrames`), no se guarda por fantasma. Un fantasma en modo ojos nunca es asustado.

### Colocación en las esquinas

- Esquinas del mapa (28×31): `{ x: 1, y: 1 }`, `{ x: 26, y: 1 }`, `{ x: 1, y: 29 }`, `{ x: 26, y: 29 }`.
- En `MAZE` esas cuatro celdas son dots (`2`); tras limpiar la celda de inicio de Pac-Man se cambian de `2` a `4`.
- No hace falta excluir muros, puerta, pen, túnel ni la celda de inicio de Pac-Man: las cuatro esquinas son celdas transitables con dot.
- Si alguna esquina no tuviera tile `2` (por ejemplo, tras un cambio futuro de mapa), no se coloca ese pellet y hay que ajustar las coordenadas.

### Reglas de estado

- Comer pellet con el susto ya activo reinicia `frightFrames` a `FRIGHT_FRAMES` y `frightenedChain` a 0, pero no vuelve a invertir direcciones.
- La inversión de dirección solo ocurre al pasar de no asustado a asustado, sobre fantasmas con `mode === 'normal'` y `releaseRemaining === 0`.
- Los fantasmas asustados que siguen dentro del pen mantienen el objetivo de salida `{ x: 13, y: 11 }`; solo eligen dirección aleatoria cuando ya están fuera.
- La cadena se corta al comer un pellet nuevo y al perder una vida.
- El temporizador se descuenta al inicio de `update()`, antes de resolver colisiones. Si llega a 0, la colisión de ese frame ya resta vida.
- Los ojos no participan en colisiones: ni matan a Pac-Man ni se pueden volver a comer.
- Al entrar en el pen en modo ojos, el fantasma pasa a `normal` y espera `60` frames (~1 s) antes de salir.

## Plan de implementación

1. **Ampliar la codificación de tiles y constantes en `src/js/maze.js`**  
   Documentar `4` como power pellet y añadir las constantes de la sección de modelo de datos. Exportar a `window` solo lo que consuman otros archivos. Prueba manual: abrir `src/index.html` y confirmar que el juego sigue igual.

2. **Colocar los 4 pellets en `createGame()` (`src/js/game.js`)**  
   Añadir un helper que, sobre la copia `grid`, cambie a `4` las cuatro celdas-esquina (`1,1`, `26,1`, `1,29`, `26,29`) que ya eran dot `2`. Contar `dotsRemaining` después de colocar los pellets (tiles `2` + `4`). Prueba manual: recargar y comprobar en consola que `game.grid` tiene exactamente cuatro `4` en esas esquinas y que `dotsRemaining` no cambia respecto de antes.

3. **Dibujar el power pellet (`src/js/render.js`)**  
   En `drawDots`, tratar el tile `4` como un círculo grande (radio ~5 px con pulso suave usando `frame`) del mismo color que los dots. Prueba manual: se ven 4 puntos grandes, uno en cada esquina del mapa.

4. **Comer el pellet (`src/js/game.js`)**  
   En `movePacman`, al pisar `4`: dejar la celda en `0`, sumar `POWER_PELLET_POINTS`, descontar `dotsRemaining`, poner `frightFrames = FRIGHT_FRAMES` y `frightenedChain = 0`. Aún sin efecto sobre los fantasmas. Prueba manual: comer un pellet suma 50, desaparece y el marcador de dots baja.

5. **Implementar el estado asustado (`src/js/game.js`)**  
   Al activarse el susto, invertir `dir` en los fantasmas `normal` ya liberados. Mientras `frightFrames > 0`: usar velocidad efectiva `0.05` y elegir dirección aleatoria entre las válidas (sin reversa salvo callejón), salvo los que están en el pen, que siguen saliendo. Descontar el timer al inicio de `update()` y, al llegar a 0, volver a velocidad y color normales. Añadir el reseteo en pérdida de vida/reinicio: `frightFrames = 0`, `frightenedChain = 0`, `mode = 'normal'` y timers restaurados. Prueba manual: activar un pellet, ver a los fantasmas azules y más lentos, y confirmar que al perder una vida todo vuelve a la normalidad.

6. **Comer fantasmas con puntuación en cadena (`src/js/game.js`)**  
   En la resolución de colisiones: si `frightFrames > 0` y el fantasma está en modo `normal`, sumar `200 × 2^frightenedChain` (máximo 1600), incrementar la cadena y pasar el fantasma a `mode = 'eyes'` sin restar vida. Prueba manual: comer dos fantasmas con un mismo pellet suma 200 y luego 400.

7. **Devolver los ojos al pen (`src/js/game.js`)**  
   En `moveGhost`, si `mode === 'eyes'`: ignorar paredes y puerta, avanzar a `0.2` hacia `PEN_CENTER` reduciendo en cada celda alineada el eje con mayor distancia Manhattan. Al cumplirse `isInPen(g)`, pasar a `normal` y fijar `releaseRemaining = 60`. Excluir a los ojos de las colisiones. Prueba manual: tras comer un fantasma, se ve solo la mirada cruzar paredes, entrar al pen y salir ~1 s después.

8. **Dibujar fantasmas asustados y ojos (`src/js/render.js`)**  
   Extender `drawGhost` para recibir el modo y si está asustado. Asustado: cuerpo azul (`#2121ff`) con ojos blancos, sin parpadeo. Ojos: dibujar solo esclerótica y pupilas, sin cuerpo. Mantener los colores por identidad en estado normal. Prueba manual: recorrer los tres estados visuales (normal, asustado, ojos) y confirmar que no hay errores de consola.

## Criterios de aceptación

- [ ] Al iniciar una partida se ven exactamente 4 power pellets grandes sobre celdas transitables.
- [ ] Hay un pellet en cada esquina del mapa (`1,1`, `26,1`, `1,29`, `26,29`) y no aparecen sobre muro, puerta, pen, túnel ni la celda de inicio de Pac-Man.
- [ ] Reiniciar mantiene los 4 pellets en las mismas esquinas y no cambia `dotsRemaining`.
- [ ] Comer un pellet suma 50 puntos, lo elimina del mapa y descuenta `dotsRemaining` en 1.
- [ ] Comer un pellet activa el susto: los fantasmas activos invierten dirección, se ven azules y se mueven a mitad de velocidad.
- [ ] Durante el susto, tocar un fantasma normal lo convierte en ojos y no resta vida.
- [ ] Los fantasmas comidos con un mismo pellet suman 200, 400, 800 y 1600 en ese orden.
- [ ] Comer un segundo pellet reinicia el timer y la cadena, sin volver a invertir direcciones.
- [ ] Los ojos ignoran paredes y puerta, llegan al pen, esperan ~1 s y vuelven a salir como fantasmas normales.
- [ ] Los ojos no matan a Pac-Man y no se pueden comer otra vez.
- [ ] A los 7 s el susto termina sin parpadeo: los fantasmas recuperan color y velocidad normales; los que iban como ojos siguen su ruta.
- [ ] Al perder una vida termina el susto, todos los fantasmas vuelven al pen con sus timers y los pellets ya comidos no reaparecen.
- [ ] Al comer todos los dots y pellets aparece `GANASTE`; al quedarse sin vidas aparece `PERDISTE`.
- [ ] Reiniciar desde el overlay crea 4 pellets nuevos con score 0 y 3 vidas.
- [ ] El HUD sigue mostrando solo `SCORE` y `VIDAS`, sin indicadores nuevos.
- [ ] No hay errores de consola al cargar ni al jugar.

## Decisiones tomadas y descartadas

- **Sí:** 4 pellets en las esquinas fijas del mapa, sustituyendo dots existentes. Decisión del usuario; mantiene el total de coleccionables y una dispersión predecible. Se descarta la colocación aleatoria por cuadrante y el azar puro.
- **Sí:** tile `4` en la copia `game.grid`. Conserva `MAZE` inmutable y una única fuente de verdad para el mapa; se descarta una lista separada de pellets que duplicaría estado.
- **Sí:** susto de 7 s con inversión, mitad de velocidad y huida aleatoria, sin parpadeo. Decisión del usuario; se descarta el aviso visual para reducir alcance.
- **Sí:** velocidad `0.05` asustado y `0.2` ojos. Mantienen la alineación de grilla cada 20 y 5 frames respectivamente; se descartan velocidades no divisoras de la celda.
- **Sí:** cadena 200/400/800/1600 con tope 1600, reiniciada por pellet y por muerte. Fiel al original y fácil de verificar; se descarta puntuación fija por fantasma.
- **Sí:** ojos que ignoran paredes y puerta, inmunes a colisiones, con 1 s de espera en el pen. Es simple y fiel; se descarta pathfinding por el laberinto por riesgo de bloqueos.
- **Sí:** al perder una vida se resetean fantasmas, susto y cadena, pero no los pellets ya comidos. Coherente con el comportamiento de los dots.
- **Sí:** timers por frames reutilizando `GHOST_RELEASE_FPS = 60`. Mantiene el patrón actual sin tocar el bucle; se descarta un `deltaTime` real, que obligaría a revisar todas las velocidades.
- **Sí:** mantener scripts globales y orden de carga actual. Se descarta migrar a módulos ES.

## Riesgos identificados

| Riesgo                                                                                  | Mitigación                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Timer por frames dependiente de la tasa de refresco (en 120 Hz el susto duraría ~3,5 s) | Es la convención actual (`releaseRemaining`); se documenta y se mantiene `GHOST_RELEASE_FPS = 60`. Cambiar a tiempo real queda para otro spec.                     |
| Invertir dirección a mitad de celda podría desalinear al fantasma                       | La inversión solo cambia el eje de avance y conserva la coordenada perpendicular; `aligned()` vuelve a coincidir en la celda anterior. Probar en pasillos y túnel. |
| Esquinas no transitables o sin dot si cambia el mapa                                     | Las cuatro esquinas actuales son dots (`2`); el helper solo cambia celdas `2` y conviene revisar las coordenadas si el mapa se modifica.                            |
| Doble conteo de `dotsRemaining` o pellets que no descuentan                             | Contar `2` + `4` una sola vez tras colocar los pellets y usar la misma rama de comida para ambos.                                                                  |
| Puntuación doble al comer un fantasma en frames consecutivos                            | El fantasma pasa a `eyes` en el mismo frame y los ojos se excluyen de las colisiones.                                                                              |
| El susto termina mientras Pac-Man se solapa con un fantasma y pierde vida de inmediato  | Comportamiento clásico aceptado; no se añade periodo de gracia para no ampliar alcance.                                                                            |
| Fin del susto abrupto sin parpadeo puede parecer un bug                                 | Decisión explícita del usuario; queda registrada aquí y en los criterios de aceptación.                                                                            |
| Los ojos podrían quedar oscilando sin llegar al pen                                     | El avance reduce estrictamente la distancia Manhattan a `PEN_CENTER` en cada celda alineada; al entrar en el área del pen se cambia a `normal`.                    |

## Qué **no** incluye este spec

- Frutas, sonidos, niveles, récords o modos scatter/chase.
- Parpadeo o barra de tiempo del susto.
- Reaparición de pellets comidos en la misma partida.
- Cambios en la IA normal, el túnel, la puerta o la velocidad base `0.1`.
- Persistencia, tests automatizados, build o módulos ES.

Cada uno de esos puntos, si llega, va en su propio spec.

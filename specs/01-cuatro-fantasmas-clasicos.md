# SPEC 01 — Cuatro fantasmas clásicos con IA diferenciada

**Estado:** Approved  
**Depende de:** —  
**Fecha:** 2026-12-07  
**Objetivo:** Reemplazar los 2 fantasmas actuales por los 4 fantasmas clásicos de Pac-Man, cada uno con un comportamiento distinto y salida escalonada del pen.

## Alcance

### Incluye

- Definir los 4 fantasmas clásicos: **Blinky** (rojo), **Pinky** (rosa), **Inky** (cian) y **Clyde** (naranja).
- Posición inicial fija de cada fantasma dentro del pen y salida escalonada por tiempo.
- IA distinta por fantasma, evaluada al llegar a una celda alineada (misma regla de decisión que hoy):
  - **Blinky (agresivo):** objetivo = celda actual de Pac-Man (`Math.round(pacman.x/y)`). Elige siempre la dirección válida que más reduce la distancia Manhattan al objetivo. Sin aleatoriedad. Empates: se conserva la primera opción evaluada en orden estable.
  - **Pinky (emboscada):** objetivo = 4 celdas por delante de la dirección actual de Pac-Man (`dir`), calculado desde su celda redondeada. Simplificación explícita: sin “overflow” del bug clásico al mirar arriba.
  - **Inky (impredecible por estado):** si su distancia Manhattan a Pac-Man es `> 8` celdas, persigue la celda actual de Pac-Man; si es `<= 8`, elige una dirección aleatoria entre las válidas (excluyendo reversa cuando hay opciones, igual que hoy).
  - **Clyde (timid/errático):** si su distancia Manhattan a Pac-Man es `> 8` celdas, persigue la celda actual de Pac-Man; si es `<= 8`, apunta a la esquina fija inferior-izquierda `{x: 1, y: 29}`.
- Todos los fantasmas mantienen la velocidad actual (`GHOST_SPEED = 0.1`) y las reglas actuales: no reversa salvo callejón, no atraviesan paredes (`1`), sí atraviesan puerta del pen (`3`), usan túnel en `TUNNEL_ROW`.
- Reset de partida/vida: al iniciar o perder una vida se restauran posiciones, direcciones y temporizadores de salida de los 4 fantasmas.
- Colores/identidad visibles coherentes con el fantasma (orden explícito por identidad).

### No incluye

- Modos scatter/frightened, power pellets, comer fantasmas, oleadas o timers globales de modo.
- Cambios de velocidad, animaciones nuevas, HUD extra, sonidos, o cambios de mapa.
- Cambios de controles, puntuación por fantasma, o refactor a módulos ES/build.

## Modelo de datos

No hay estructuras externas/persistencia. Cambios en estado en memoria (JS global, mismo patrón actual):

- `GHOST_STARTS` en `src/js/maze.js` pasa de 2 a 4 entradas. Cada entrada:
  - `name`: `'blinky' | 'pinky' | 'inky' | 'clyde'`
  - `kind`: `'blinky' | 'pinky' | 'inky' | 'clyde'` (identidad de IA)
  - `x`, `y`: celda inicial dentro del pen
  - `dir`: dirección inicial (`'up'`)
  - `releaseDelay`: segundos antes de salir (`0 | 3 | 6 | 9`)
- Estado de fantasma en `createGame()` (`src/js/game.js`) añade:
  - `name`, `releaseDelay`, `releaseRemaining` (contador en frames/ticks; 60 ticks ≈ 1s, coherente con el bucle `requestAnimationFrame` actual)
  - conserva `x, y, dir, speed, kind`
- Mapeo visual en `src/js/render.js`: arreglo de colores por identidad/orden de `game.ghosts` = `[Blinky rojo, Pinky rosa, Inky cian, Clyde naranja]` (`['#ff0000', '#ffb8ff', '#00ffff', '#ffb852']`).

Configuración inicial (confirmada):

- Blinky: rojo, `{x:13, y:14}`, `dir:'up'`, `releaseDelay:0`
- Pinky: rosa, `{x:12, y:14}`, `dir:'up'`, `releaseDelay:3`
- Inky: cian, `{x:14, y:14}`, `dir:'up'`, `releaseDelay:6`
- Clyde: naranja, `{x:15, y:14}`, `dir:'up'`, `releaseDelay:9`

## Plan de implementación

1. **Definir los 4 fantasmas en `src/js/maze.js`**  
   Reemplazar `GHOST_STARTS` por las 4 entradas clásicas con `name/kind/x/y/dir/releaseDelay`. Mantener exports globales existentes (`window.GHOST_STARTS`).

2. **Extender estado y reset en `src/js/game.js`**  
   En `createGame()` crear 4 fantasmas con `releaseRemaining = releaseDelay * 60`. En `resetPositions()` restaurar `x/y/dir/releaseRemaining` desde `GHOST_STARTS` para los 4. Mantener `createGame/update/DIRS` en `window`.

3. **Implementar salida escalonada**  
   En el update por fantasma: si `releaseRemaining > 0`, decrementar y no mover ni decidir dirección; cuando llega a 0, el fantasma se mueve con la lógica normal (dirección `up`, puede cruzar puerta).

4. **Implementar IA por identidad en `src/js/game.js`**  
   Extraer cálculo de objetivo por `kind` (`blinky/pinky/inky/clyde`) y un selector común de mejor dirección por Manhattan (con opciones válidas, sin reversa salvo callejón). Pinky usa celda 4-ahead de la dirección de Pac-Man; Inky/Clyde usan umbral de 8 celdas. Mantener `canMove/wrapTunnel/aligned` y velocidad `0.1`.

5. **Alinear renderizado por identidad en `src/js/render.js`**  
   Reordenar/confirmar `GHOST_COLORS` al orden de identidad (Blinky, Pinky, Inky, Clyde). Dibujar los 4 fantasmas desde `game.ghosts` sin asumir solo 2.

6. **Verificación manual (smoke test)**  
   Abrir `src/index.html`, jugar una partida completa y validar criterios de aceptación.

## Criterios de aceptación

- [ ] Al iniciar, se ven 4 fantasmas en el pen con colores clásicos: Blinky rojo, Pinky rosa, Inky cian, Clyde naranja.
- [ ] La salida es escalonada: Blinky sale de inmediato; Pinky ~3s después; Inky ~6s; Clyde ~9s. Antes de salir, cada uno permanece en su celda inicial.
- [ ] Blinky persigue agresivamente a Pac-Man: ante intersecciones, toma de forma consistente la ruta que reduce la distancia a la celda actual de Pac-Man (sin movimiento aleatorio).
- [ ] Pinky, Inky y Clyde muestran comportamientos observables distintos entre sí y distintos de Blinky (emboscada 4-ahead / cambio por distancia<=8 / retirada a esquina por distancia<=8).
- [ ] Los 4 respetan paredes, usan el túnel correctamente y pueden salir por la puerta del pen; no quedan atrapados permanentemente por reversa inválida.
- [ ] Al colisionar un fantasma con Pac-Man se pierde una vida y los 4 vuelven a su posición/timer inicial (salida escalonada se repite). Con vidas en 0 aparece estado de derrota.
- [ ] Al comer todos los dots aparece estado de victoria; el botón Reiniciar inicia una partida nueva con 4 fantasmas y score/vidas reiniciados.
- [ ] No hay errores de consola al cargar y jugar (`src/index.html`).

## Decisiones tomadas y descartadas

- **Clásicos de Pac-Man (tomada):** se usan Blinky/Pinky/Inky/Clyde por ser reconocibles; se descartan nombres propios.
- **IA simplificada pero diferenciada (tomada):** reglas deterministas/claras basadas en distancia Manhattan y celda objetivo; se descarta replicar fielmente toda la IA arcade original (scatter/chase waves, bug de Pinky hacia arriba, vector de Inky con Blinky) por alcance MVP.
- **Blinky 100% agresivo (tomada):** sin aleatoriedad y misma velocidad `0.1`; se descarta aumentar velocidad por riesgo de romper alineación de grilla.
- **Salida escalonada por tiempo (tomada):** 0/3/6/9 s, determinista y fácil de probar; se descarta por contador de dots para no acoplar con progreso de partida.
- **Sin nuevas mecánicas (tomada):** no power pellets/frightened/modos; se descarta por estar fuera del alcance pedido.
- **Implementación global (tomada):** mantener scripts/globales y orden de carga actual; se descarta migración a ES modules.

## Riesgos identificados

- **Alineación de movimiento:** cambios de velocidad/timers pueden desalinear celdas; mitigar manteniendo `0.1` y lógica `aligned()`.
- **IA de Inky:** una regla demasiado compleja puede introducir bugs; la regla por umbral (perseguir/leatorio) es simple pero cumple “distinto”.
- **Bloqueo en pen/puerta:** si el timer no se coordina con `canMove`/dirección, un fantasma podría quedarse atrapado; mitigar reseteando `dir:'up'` y liberando por timer.
- **Orden color-identidad:** hoy los 4 colores existen pero el orden no coincide con la identidad propuesta; requiere reordenar explícitamente para evitar confusión visual.

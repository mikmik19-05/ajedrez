# Aperturas de ajedrez

App web instalable (PWA) para aprender aperturas en el móvil **sin conexión**. No tiene servidor: el progreso se guarda en el navegador.

## Instalarla

1. Con internet, abre https://mikmik19-05.github.io/ajedrez/ en el móvil.
2. iPhone (Safari): *Compartir → Añadir a pantalla de inicio*. Android (Chrome): *menú → Instalar aplicación*.
3. **Ábrela una vez desde el icono con internet** y espera a que en *Ajustes* ponga «✓ Lista para usar sin conexión».

## Qué hace

- **Aperturas:** busca entre 3.865 líneas con nombre (en español o inglés), o mueve en el tablero y verás las aperturas que siguen por ahí. Con *Negras* también puedes mover directamente tu respuesta.
- **Entrenar:** la máquina juega de rival. *Aprender* enseña tus mejores opciones en cada turno; *Examen* las oculta y corrige. Puedes cambiar la jugada del rival para ver qué hacer contra cada respuesta.
- **Progreso:** aperturas practicadas y repaso de las posiciones falladas.

## De dónde salen los datos

- **Jugadas y porcentajes:** 702.139 partidas de Lichess de julio de 2014 (CC0), sin bala. «Principiante» es media de menos de 1500 en Lichess y «Avanzado», de 1700 o más; las partidas intermedias pesan una cuarta parte en ambos.
- **Evaluaciones:** Stockfish 19, 800.000 nodos en las 2.000 posiciones más jugadas y 100.000 en el resto (en 80 posiciones al azar contrastadas a 1.000.000 de nodos, ninguna recomendación perdía más de un 5 %), propagadas hacia atrás por el árbol.
- **Fuera del libro:** Stockfish 19 lite en el propio móvil, cerca de 1 segundo por jugada.
- La «recomendada» es la más jugada entre las que pierden como mucho un 2 % de probabilidad de victoria respecto a la mejor.

## Regenerar el libro

En `herramientas/`, en este orden: `extrae.py`, `arbol.py`, `evalua.py` (reanudable y en paralelo) y `construye.py`. Necesitan `chess` y `zstandard`. En cada cambio, sube `VERSION` en `app.js` y `CACHE` en `sw.js`.

Para probarla en el ordenador: `python -m http.server 8126` y abre `http://localhost:8126`.

## Licencia

GPLv3 (ver `LICENSE`), por incluir [Stockfish.js](https://github.com/nmrugg/stockfish.js) y las piezas *cburnett*. Nombres de aperturas: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).

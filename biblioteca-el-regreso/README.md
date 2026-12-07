# Biblioteca El Regreso

La biblioteca del campo El Regreso, recreada libro por libro a partir de fotos de los muebles reales. Se abre en `/biblioteca-el-regreso/`. Es un sitio estático (`index.html`, `styles.css`, `decor.js`, `app.js` y `data/`), sin compilación.

## Qué tiene

- **Dos bibliotecas dibujadas** con las molduras, columnas y adornos de los muebles reales (El pensador, la gata Bastet, el caballo, el toro, el microscopio y las sillitas de arriba). Cada lomo tiene el color, el alto, el grosor y la tipografía aproximados del libro real, en el mismo orden de izquierda a derecha.
- **354 libros** con título, autor, año, categoría y tres resúmenes: corto, medio y largo.
- **Al pasar el mouse** por un lomo aparece el resumen del largo elegido. **Al tocarlo o hacer clic** se abre la ficha: tapa en 3D, ubicación exacta (biblioteca, estante y lugar), resumen y el estado de lectura. Con las flechas se pasa al libro de al lado.
- **16 categorías** (historia argentina, biografías, clásicos, campo y veterinaria, etc.) que iluminan los libros en el estante, **buscador** (tecla `/`) y filtro por estado.
- **Leído / Leyendo / Quiero leerlo**: cada libro marcado muestra un señalador de color que asoma por arriba del lomo. Un contador arriba muestra cuántos se leyeron.
- **Cuentas**: se entra con la misma cuenta de los otros proyectos del Lab (`/api/auth`). Las marcas se guardan en `/api/biblioteca`, y en **Estadísticas** y en cada ficha se ve qué leyó cada persona de la familia. Sin cuenta (o donde no hay API, como GitHub Pages) las marcas quedan en el navegador; al entrar se suman a la cuenta.
- **¿Qué leo?** elige al azar un libro no leído, respetando los filtros.
- **Cuentos, capítulos y cantos**: en las antologías y en los clásicos divididos en partes, la ficha suma una pestaña (por ejemplo **Cuentos 8**) con un índice desplegable y un resumen de cada parte. Diez libros ya los traen cargados (en `partes` dentro de `data/resumenes/<id>.json`). En cualquier libro, la familia puede sumar un cuento o capítulo por su nombre, o sacarle una foto al índice; con la IA activada, cada parte recibe su resumen. Lo que suma la familia se guarda en `/api/partes` y lo ven todos.
- **Catálogo** en lista ordenable, **Estadísticas** y las **Fotos** originales.
- Cada libro tiene su link: `#libro/montecristo`.

## Corregir o agregar libros

Cada archivo de `data/` es un estante, en orden (`a1.js` es el de arriba de la Biblioteca I). El formato está explicado en `data/core.js`. El campo `q` indica qué tan segura es la identificación: los que tienen `q: 2` o `q: 3` (lomos que no se leen bien en las fotos) aparecen en **Estadísticas → Por confirmar** para revisarlos. Los libros de Javier Gregorini (`fam: true`) tienen resúmenes provisorios para que los complete la familia.

## Pruebas

`node tests/biblioteca.cjs` (incluido en `npm test`) levanta el sitio con la API en memoria y prueba lomos, vista previa, ficha, marcas, búsqueda, categorías, estadísticas, cuenta y celular.

## Elegir un libro en tres pasos

1. **Bibliotecas** (`#room`): la página abre directo en la sala, con los dos muebles dibujados. Se toca uno.
2. **Estantes** (`#A`, `#B`): el mueble entero entra en la pantalla y cada estante es un botón grande, con su número, cuántos libros tiene y sus categorías principales. Si hay una búsqueda o un filtro, cada estante dice cuántos coinciden.
3. **Un estante** (`#A3`): solo ese estante, con los lomos grandes. Se puede ver como **Lomos** o como **Lista**, pasar al estante anterior o siguiente, y con el botón de la cámara (a la derecha) sacarle una foto para actualizarlo.

La ficha de un libro se abre desde el estante y, al cerrarla, se vuelve al mismo estante. La búsqueda, "¿Qué leo?" y los links a un libro llevan directo a su estante.

## Buscador

Desde la primera letra aparece un desplegable con los libros que coinciden (título, autor o tema) y también con los cuentos, relatos y cantos que hay dentro de los libros: escribir «hansel» lleva a *Hansel y Gretel*, abierto dentro de los cuentos de Grimm. Se elige con el mouse, con el dedo o con las flechas y Enter. Los nombres de los cuentos salen de `data/cuentos.js`, que se genera con `python3 data/generar-cuentos.py` cada vez que se cambian los cuentos en `data/resumenes/`.

## Cuentos dentro de los libros

Los libros de cuentos (Grimm, Andersen, Borges, Quiroga, Poe, Kafka, Lovecraft) y las fábulas de Esopo tienen, además del resumen corto y el largo, una pestaña con el resumen de cada cuento: de una página, con el argumento completo (final incluido) y un párrafo sobre su sentido y su contexto. Las fábulas tienen un resumen algo más corto, porque los originales son de pocas líneas. La Ilíada y la Odisea tienen un resumen breve de cada canto.

## Borrar un libro

En la ficha, **🗑 Borrar** saca el libro de la biblioteca para toda la familia (hace falta tener cuenta). Queda anotado en *Datos → Ya no están*, desde donde quien lo borró puede deshacerlo.

## ¿Qué falta?

El botón **🧭 ¿Qué falta?**, al lado de "¿Qué leo?", compara la biblioteca con listas de referencia y muestra qué libros no están:

- **Los 100 más vendidos de la historia**, según la lista de Wikipedia "List of best-selling books" (libros individuales, sin textos religiosos), con las ventas estimadas.
- Clásicos por tema: literatura universal, latinoamericana y argentina, historia argentina y universal, filosofía, misterio y aventura, infantil, economía, desarrollo personal, psicología, ciencia, biografías, Patagonia y viajes, y religión. Estas listas son una selección de las obras que más se repiten en los cánones de cada tema, no un ranking oficial.

Cada lista dice cuántos tienen ("Tienen 14 de 100") y cuáles faltan. Si un libro sí está pero no figura, **＋ Lo tenemos** abre el formulario de libro nuevo ya completo; **Buscar ↗** lo busca en Google Libros. Un libro cuenta como presente si un título del catálogo contiene el de la lista (o uno alternativo) y coincide el apellido del autor. Las listas están en `data/faltan.js`.

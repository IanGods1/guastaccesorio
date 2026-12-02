# Guastaccesorio (web)

Versión web de **Guastaccesorio**: consulta qué modelos de teléfono comparten el mismo **case** y el mismo **vidrio templado** (Normal, 9D o Privacy). Se abre con un enlace, sin instalar nada, también en iPhone.

**Enlace:** https://iangods1.github.io/guastaccesorio/

Usa **la misma base de datos de Firebase y las mismas contraseñas** que la app Android: lo que cargues en una lo ve la otra y los trabajadores.

- **Administrador:** buscar, agregar/editar/eliminar modelos y grupos, importar y exportar (CSV o Excel), cambiar contraseñas y cerrar sesión.
- **Trabajador:** solo buscar y ver compatibilidades. No existen para él las pantallas de administración.
- **Sesión permanente:** se escribe la contraseña una sola vez; después la página abre directo. La sesión del trabajador se cierra sola cuando el administrador cambia la contraseña de trabajador (al instante con internet, o la próxima vez que se abra). Sin internet se usa la última sesión válida.
- **Sin internet:** guarda una copia de los datos en el navegador para buscar; los cambios se suben al volver la conexión.
- Cinco contraseñas incorrectas bloquean el ingreso durante 1 minuto.

---

## Apariencia: cambiar el color de la app

El botón **paleta** 🎨 (arriba a la derecha en el inicio, y **Configuración → Apariencia**) abre el selector:

- **Color:** Azul marino (el de siempre), Azul, Turquesa, Verde, Morado, Granate, Naranja, Grafito, o **Otro** para elegir cualquier color con la rueda del teléfono. El cambio se ve al instante, con una vista previa.
- **Modo:** Sistema, Claro u Oscuro.
- Se guarda **en cada dispositivo**: cada persona (administrador o trabajador) elige el suyo; no cambia el de los demás.
- Cualquier color que elijas genera sus propios tonos claros y oscuros, y el código **ajusta la intensidad para que el texto siempre se lea bien** (hay pruebas automáticas de contraste con 360 tonos).
- También cambia el color de la barra del navegador del teléfono.

La web tiene un diseño nuevo: buscador grande con degradado, accesos en mosaicos, avatares con el color de cada marca, pestañas tipo píldora, tarjetas suaves y animaciones discretas (se desactivan si el teléfono pide menos movimiento).

> Si en una versión anterior guardaste una llave de IA en este navegador, la web la borra sola. Si llegaste a crearla en console.anthropic.com, anúlala allí (API keys).

---

## Trabajadores con usuario y contraseña

**Publica otra vez `firestore.rules`** (agrega `workers` y `private_workers`, y deja que las ventas lleven el nombre).

En **Configuración → Trabajadores con usuario y contraseña** (o el botón *Trabajadores* del inicio) el administrador agrega a cada trabajador con su **nombre, usuario y contraseña** (la contraseña la ve al crearla para pasársela). El trabajador entra escribiendo su **usuario** y su contraseña en la pantalla de acceso; quien no tiene usuario sigue entrando con la contraseña general (campo Usuario vacío), igual que el administrador. Sus **ventas y cierres de caja llevan su nombre**, y el Historial y Capital muestran lo vendido **por trabajador**. El administrador puede **cambiar su contraseña** (se cierra su sesión), **desactivarlo** o **eliminarlo** (pierde el acceso al instante) y sus ventas anotadas se conservan. La contraseña de cada uno se guarda como clave derivada (PBKDF2), igual que la general; no se puede mandar una venta con el nombre de otro trabajador (lo impiden las reglas). Prueba: `npm run build:test && NODE_PATH=$(npm root -g) node e2e/workers.cjs`.

## Ventas del día, inventario y cierre de caja

**Antes de usarlo, publica las reglas nuevas** (una sola vez): copia todo el archivo `firestore.rules` en Firebase → Firestore Database → Reglas → Publicar. Sin eso las ventas no se guardan.

- **Inventario** (todos lo ven en tiempo real, solo el administrador lo cambia): el administrador agrega productos con precio y cuántos hay; toca un producto para cambiar precio, sumar o restar existencias o eliminarlo. Las existencias salen de: entradas + ajustes − ventas.
- **Productos por caja:** al crear o editar un producto el administrador elige si se vende en **las dos cajas**, **solo la Caja 1** o **solo la Caja 2**. Cada caja solo ve y vende sus productos (el inventario es el mismo; el trabajador abre el inventario en su caja y puede cambiar el filtro, el administrador ve todos).
- **Cada trabajador usa una sola caja:** la primera vez que abre **Ventas del día** en su teléfono elige Caja 1 o Caja 2 y queda **fija en ese teléfono** (lleva sus propias ventas y su propio cierre). Solo el administrador puede cambiarla, con el botón *Cambiar caja* y su contraseña (se comprueba en una sesión aparte, sin cerrar la del teléfono). El administrador puede ver y usar las dos. Abajo, todos ven **las ventas del día de las dos cajas**, cada una con su total y su fondo. Ojo: esto controla el teléfono, no las reglas de Firebase.
- **Ventas del día** (administrador y trabajadores): se escoge el producto, la cantidad y el precio (viene el del producto, se puede cambiar si se vendió a otro precio) y **Anotar venta**. Pide confirmación y avisa si se vende más de lo que hay. Lo anotado **no se puede editar ni borrar** (lo impide la nube, no solo la pantalla). El inventario baja al instante en las dos cajas.
- **Guardar la cuenta del día**: cada caja guarda su cuenta por separado con el **fondo** que deja. Al guardar, esa caja queda **limpia** en Ventas (ya no muestra sus ventas) y se bloquea: no se puede anotar ni modificar nada de ese día. La otra caja sigue abierta.
- **Historial de cuentas** (botón en el inicio y en Ventas): las ventas de cualquier día (hoy, ayer, o el que elijas con las flechas o el calendario), de las dos cajas, con su total, fondo y resumen por producto. Todos pueden mirar; **solo el administrador puede borrar una venta o reabrir una cuenta guardada** (la caja queda libre otra vez).
- **Administrador**: ve el total vendido y el fondo de las dos cajas de cualquier día (selector de día), lo que se vendió por producto, puede borrar una venta (vuelve al inventario) y reabrir un día cerrado.
- Se maneja en quetzales (Q). El día es el de la fecha del teléfono. Prueba en navegador: `npm run build:test && NODE_PATH=$(npm root -g) node e2e/shop.cjs`.

## Hacer inventario (lista aparte)

Botón **Hacer inventario** en el inicio (administrador y trabajadores). Es una **lista aparte: no cambia ni guarda nada en el inventario de la tienda**. Se escribe el **producto** (ej. Case, funda), **cuántos hay** y su **costo**, y se toca **Agregar a la lista**: lo del mismo nombre se suma solo (sin importar mayúsculas ni acentos) y arriba se ve el total (cantidad × costo). El producto empieza en **Case** (si se deja vacío se usa Case), *Cuántos hay* empieza en 0, y si se te olvidó un producto basta con escribir **solo su costo** y tocar Agregar: cuenta como 1 pieza y se suma al total. Mientras escribes sugiere productos de la tienda (por nombre, precio o código) solo para rellenar el nombre y el costo (el costo solo si eres administrador y lo tienes anotado); **Escanear** abre la cámara y cada lectura suma 1 al producto de la tienda con ese código. Cada renglón muestra en números pequeños la **hora y el minuto** en que se agregó (la última vez) y, al tocarlo, el detalle de cada cantidad con su hora (ej. 12:10 +5 · 12:14 +3); también va en el mensaje de WhatsApp. **Cada cantidad conserva su propio costo** (5 a Q20 + 3 a Q22 = Q166; el renglón muestra la cuenta exacta, ej. "5×Q20.00 + 3×Q22.00 = Q166.00", y en WhatsApp sale el desglose). Al final de la lista (y del resultado) hay un cuadro **Total del inventario** con las unidades y la suma exacta de cantidad × costo de todos los renglones. Al agregar sale un aviso con lo que se sumó y el total exacto del renglón; un renglón de un conteo anterior conserva su costo al agregarle otro. La lista de la pantalla principal muestra **una línea por cada vez que se agregó algo** (ej. `9 × Q29.00 = Q261.00 · 13:22`), la más reciente arriba, y al final el total; tocando una línea se corrige solo esa (cantidad, costo o nombre) o se borra, y desde ahí también se puede **agregar otra pieza** que se te olvidó (costo y, si quieres, cantidad; sin cantidad cuenta como 1) o abrir **todo el producto**. En el detalle del producto se abre una ventana (arriba, para que el teclado no la tape) donde se puede **agregar otro costo** al mismo producto sin poner cantidad (cuenta como 1), o corregir el nombre, el costo de todas las piezas o la cantidad exacta. Ahí mismo, **cualquiera (también los trabajadores) puede borrar una cantidad que se agregó mal** con el bote de basura junto a ella (se resta del total y el resto se queda) o **quitar el producto** de la lista; ambas piden confirmación. **Terminar y ver el resultado** muestra la lista con el total y se manda con **Enviar por WhatsApp** (a un número con código de país, o eligiendo el contacto) o se copia. **El conteo se guarda solo en el teléfono en cada cambio**, en dos lugares (localStorage e IndexedDB, que termina de escribir al instante; si la primera copia se pierde por un cierre brusco, se recupera de la segunda), con una copia de respaldo y pidiendo al navegador que no lo borre: si se apaga, se reinicia o se cierra la app, sigue ahí hasta que lo termines o lo empieces de cero. Un conteo hecho con la versión anterior (con productos de la tienda) se convierte solo a esta lista. El escáner con la cámara también está junto al buscador de Ventas y de Precios; necesita permiso de cámara. **Respaldo en la nube del último total:** en cada cambio se sube a la nube SOLO el último total de cada teléfono (quién, productos, unidades, total en Q y hora; ninguna línea), en la colección `inventory_totals` (un documento por teléfono, se sobrescribe). Si el trabajador borra líneas o empieza de cero, queda el último total que no estaba vacío; el administrador lo ve en *Hacer inventario* ("Últimos totales subidos a la nube") y puede quitarlo. Requiere publicar `firestore.rules`. Prueba: `npm run build:test && NODE_PATH=$(npm root -g) node e2e/count.cjs` (usa ffmpeg y una cámara simulada).

## Categorías, búsqueda por precio y pantalla Precios

- **Categorías** de producto: Protectores, Cargadores, Cables, Bocinas, Gorras, Accesorios infantil, Accesorios para hombres y Carros eléctricos; el administrador también puede escribir una nueva ("Otra categoría…") al agregar o editar un producto. El Inventario tiene botones por categoría.
- **El inventario es uno solo para las dos cajas** (ya no se asigna un producto a una caja). La caja se elige al **anotar la venta**, según en cuál se deja el dinero. Debajo de cada caja salen letras pequeñas con su nombre (Caja 1: Accesorios, Caja 2: Carros eléctricos; están en `CAJA_NAMES` de `src/core/shop.js`).
- **Buscar** en Inventario, Ventas y Precios: por nombre, categoría, código de barras o **precio** ("50" o "Q50" encuentra los de ese precio y los que empiezan con 50).
- **Precios** (botón en el inicio, para todos): lista de productos con su precio grande para decir "a cómo sale", con botones por categoría y buscador.

## Precio de costo y precio para dar

**Publica otra vez `firestore.rules`** (agrega `costs`).

Cada producto tiene tres precios: **costo** (lo que te cuesta; **solo el administrador lo ve**, se guarda aparte en `costs`), **venta** (a cómo sale) y **para dar** (lo más bajo que se puede dar; lo ven los trabajadores). Al anotar una venta por debajo del precio para dar, la app avisa antes de confirmar (no lo bloquea). El administrador ve en Precios el costo y cuánto gana, en Inventario el valor a costo, y en Ventas la ganancia aproximada del día (venta − costo actual).

## Código de costo (letras) y Capital

**Publica otra vez `firestore.rules`** (agrega `capital` y `purchases`, solo para el administrador, y permite el costo en letras en las ventas).

- **Código de costo:** el costo se muestra con letras con la clave **SUMEXICANO** (S=0 U=1 M=2 E=3 X=4 I=5 C=6 A=7 N=8 O=9; ej. Q15 = UI, Q80 = NS, Q30.67 = ES.CA). El trabajador ve el código (nunca el número, que sigue guardado aparte solo para el administrador) en Ventas, Precios e Inventario. Al escribir el costo de un producto se puede usar el número o las letras, y la app muestra la conversión. *Inventario → Poner código de costo a N productos* lo agrega a los que ya tenían costo. La clave está en `src/core/costcode.js`. Es solo una forma de disimular el costo, no una protección fuerte.
- **Capital** (botón solo para el administrador) es para **Case y Protectores** ("por capital", sin contar piezas): se crea la bolsa con el capital que tienes hoy (*Agregar una categoría por capital*). **Quien vende un Case escribe el costo en letras que trae la pieza** (ej. UI = Q15) y el precio al que lo vendió; el capital baja por ese **costo** (5 de UI + 3 de MI = 5×15 + 3×25), no por lo cobrado. *Subir capital* suma una compra (ej. Q3,000). La pantalla muestra el capital que queda, lo vendido por costo en letras y por caja, el dinero que entró, la ganancia y el capital subido, por mes. Si una venta de la bolsa no trae el costo en letras, se toma el costo del producto o un % que se puede poner al crear la bolsa (si no hay ninguno, la pantalla avisa). Los productos de la bolsa no cuentan piezas. Las demás categorías se controlan por productos en Inventario; ahí, *Anotar compra de este producto* (piezas y total pagado) suma existencias y actualiza el costo con el promedio. Prueba: `npm run build:test && NODE_PATH=$(npm root -g) node e2e/capital.cjs`.

## Códigos de barras y etiquetas

**Publica otra vez `firestore.rules`** (agrega la colección `barcodes`).

- Cada producto recibe un **código EAN-13 único** al crearlo (empiezan con 2: rango de uso interno, no chocan con códigos de fábrica). La app siempre toma el siguiente número libre y además la nube rechaza un código repetido (el código es el id del documento en `barcodes`), aunque dos personas lo intenten a la vez.
- En el formulario del producto el código ya viene puesto; si el producto trae código de fábrica (EAN-13 o UPC-A) se escribe o escanea ahí, y la app avisa si ya lo usa otro producto. Cambiarlo o borrar el producto libera el anterior.
- **Inventario → Generar códigos que faltan** les pone código a los productos que ya estaban.
- **Inventario → Etiquetas para imprimir:** etiqueta con nombre, código de barras y precio en 40×30, 50×30 o 60×40 mm. **Compartir / guardar imagen** la manda a Labelife (u otra app) o la guarda como PNG. Verificado con un lector de códigos real.
- **Ventas → buscador:** un lector USB o Bluetooth (que escribe el código y manda Enter) o teclear el código elige el producto y su precio. Escanear con la cámara no está incluido (iPhone/Safari no tiene la función necesaria).

## Teléfonos nuevos (automático)

El botón **Teléfonos nuevos** muestra los lanzamientos de las marcas populares (Apple, Samsung, Xiaomi, Motorola, Huawei, Honor, Google, OnePlus, Oppo, Realme, Vivo, Nokia, Infinix, Tecno), con botones por marca. Cada día, GitHub busca solo los nuevos en Wikidata (flujo "Buscar teléfonos nuevos"), guarda `data/novedades.json` y vuelve a publicar la web. Para buscar ya: Actions → "Buscar teléfonos nuevos" → Run workflow. El administrador puede agregar uno o todos a su lista de modelos con un toque. Wikidata puede tardar en tener un modelo recién salido.

## Escanear lista (foto)

Solo para el administrador: en **Administrar datos → Escanear lista (foto)**. Elige el tipo de lista (Case, Vidrio normal, 9D o privacy), toma la foto o elígela de la galería y los grupos de compatibles se agregan y se suben solos a esa categoría. Cada renglón con varios modelos (separados por coma, "/", "-" o "+"), o cada bloque separado por un espacio, es un grupo. Siempre queda **Deshacer lo que agregué**. Si desmarcas "Subir solo, sin revisar antes", primero te muestra el texto leído para que lo corrijas. La lectura se hace en el teléfono (la foto no se envía a ningún lado). Prueba en navegador: `npm run build:test && NODE_PATH=$(npm root -g) node e2e/scan.cjs`.

### Leer con IA (más preciso)

En **Escanear lista** puedes pegar una llave de API de Anthropic (empieza con `sk-ant-`) en la tarjeta "Leer con IA". Desde entonces cada foto se lee con visión de Claude (Sonnet 5.5 por omisión, o Haiku 5.5 más barato): entiende diseños, ángulos y texto con estilo, y devuelve los grupos ya ordenados. La foto se envía a Anthropic (unos centavos por foto). La llave se guarda solo en el navegador de ese dispositivo (no en la nube ni en el repositorio); ponle un límite de gasto en la consola de Anthropic. Sin llave se usa el lector del teléfono (OCR), que solo funciona bien con texto limpio. Siempre se puede revisar antes de subir y deshacer.

## Pegar información de una IA

Solo para el administrador (en **Administrar datos → Pegar información de una IA**).

1. Escribe el modelo (ej. "iPhone 13") y toca **Copiar la pregunta para la IA**. Pégala en ChatGPT, Claude u otra IA: la pregunta ya le pide la respuesta en el formato que la app entiende.
2. Copia la respuesta de la IA y pégala en el cuadro (o toca **Pegar del portapapeles**).
3. Revisa la vista previa (qué grupos y modelos son nuevos y cuáles ya existen) y toca **Agregar y subir a la nube**. Los trabajadores lo ven en segundos.

- **Desde una foto:** en el paso 2 toca **Leer una lista desde una foto**, elige si la lista es de Case o de vidrio (normal, 9D o privacy) y toma o elige la foto. La app lee el texto en el propio teléfono (la imagen no se envía a ningún lado) y arma los grupos: cada renglón con varios modelos separados por coma, "/", "-" o "+", o cada bloque separado por un espacio en blanco, es un grupo de compatibles. El texto queda en el cuadro para que lo corrijas y luego revises la vista previa. La primera vez descarga el lector (unos 10 MB). Funciona mejor con foto recta, cerca y con buena luz.
- **Subir automáticamente:** marca "Agregar y subir solo al pegar" y se agrega al pegar, sin tocar el botón. Si el texto no se entiende, no agrega nada.
- **Deshacer:** después de agregar aparece "Deshacer lo que agregué", que también lo quita de la nube.
- Entiende listas ("Case: iPhone 13, iPhone 14"), abreviaciones ("iPhone 13/14/15"), viñetas, y tablas de Markdown, CSV o Excel pegado. Si pegas algo que ya existe, no se duplica.
- La información viene de la IA y puede tener errores: verifícala con el producto antes de venderlo.

## Activarla en GitHub (una sola vez)

Cada cambio en `main` se prueba, se compila y se deja en la rama `gh-pages` (flujo **Publicar web**, pestaña **Actions**). Falta decirle a GitHub que muestre esa rama:

1. En este repositorio: **Settings** → **Pages** (menú izquierdo).
2. En **Build and deployment → Source** elige **Deploy from a branch**.
3. En **Branch** elige **gh-pages** y la carpeta **/ (root)** → **Save**.
4. Espera 1 o 2 minutos y abre el enlace de arriba.

Si `gh-pages` no aparece en la lista, abre la pestaña **Actions → Publicar web → Run workflow** y espera el ✓ verde.

## Usarla en el teléfono

- Abre el enlace (Safari en iPhone, Chrome en Android).
- **iPhone:** botón **Compartir** → **Añadir a pantalla de inicio**.
- **Android:** menú ⋮ → **Instalar aplicación**.
- La primera vez se necesita internet para entrar; después abre directo.

## Si al entrar aparece un error de Firebase

- **"La clave de Firebase no permite usar la web"**: registra la app web en Firebase. Consola de Firebase → tu proyecto `guastaccesorio-1c7b0` → ⚙️ **Configuración del proyecto** → **Tus apps** → **Agregar app** → **Web** (`</>`) → registrar. Copia el `firebaseConfig` que muestra y reemplaza el de [`src/config.js`](src/config.js).
- **`auth/unauthorized-domain`**: Firebase → **Authentication → Configuración → Dominios autorizados → Agregar dominio** → `iangods1.github.io`.
- **"Firebase rechazó la operación"**: falta publicar las reglas de [`firestore.rules`](firestore.rules) en Firestore (pestaña **Reglas**).
- Además, deben estar activados en **Authentication → Método de acceso**: *Correo electrónico/contraseña* y *Anónimo*.

## Notas

- Usa **un solo dispositivo como administrador a la vez** (web o Android) para evitar cambios cruzados.
- Este sitio comparte el dominio `iangods1.github.io` con otras páginas tuyas (por ejemplo `/my-proyect/`). Cada una usa su propia ruta y su propia caché, y el service worker de esta página solo borra las cachés que empiezan con `guastaccesorio-`. Si otra página limpia las cachés del dominio, la copia sin internet de esta se vuelve a crear en la siguiente visita con internet.
- La clave que se guarda en la nube para la contraseña de trabajador se calcula igual que en Android (PBKDF2-HMAC-SHA256), así que un trabajador entra con la misma contraseña en las dos versiones. Hay una prueba que lo comprueba con valores calculados en Java.

## Para quien programe

```bash
npm ci
npm test            # pruebas de la lógica: búsqueda, importación, contraseñas, sesiones...
npm run build       # genera dist/ (lo que se publica)
npm run build:test  # versión con la nube simulada, para la prueba en navegador:
NODE_PATH=$(npm root -g) node e2e/smoke.cjs [carpeta-de-capturas]   # requiere Playwright
```

```
src/core/    Lógica sin dependencias: búsqueda, marcas, clases de vidrio, datos, CSV, Excel, contraseñas
src/ui/      Pantallas: acceso, buscador, resultados, modelos, administración, grupo, configuración, apariencia
src/core/theme.js  Colores: genera los tonos claros y oscuros de cualquier color y cuida el contraste
src/auth.js  Contraseñas, roles, sesión permanente, bloqueo
src/backend-firebase.js  Acceso a Firebase · src/backend-memory.js  nube simulada (solo pruebas)
test/        Pruebas automáticas · e2e/ prueba completa en navegador · build.mjs genera dist/
```

La app Android está en el repositorio `my-proyect` (rama `claude/casematch-android-app-2a4r13`).

## Ventas: productos sin registrar y Case rápido

- **Sin registrar:** si en el buscador de *Ventas del día* no sale ningún producto, aparece el botón **Vender "texto" sin registrarlo**. La venta se anota con ese nombre y su precio, aparece en la venta del día y en el Historial, y **no cambia el inventario**.
- **Case (lleva tu capital):** botón fijo arriba del buscador. El nombre siempre es **Case**; se escribe el precio y el **costo en letras** de la pieza. Esa venta cuenta **siempre** en el capital de Case (aunque todavía no hayas puesto capital: empieza en 0 y va restando; con *Subir capital* / *Cambiar capital* en Capital se ajusta). Se guarda en la nube como cualquier venta, así que en **Capital → Case** se ve el capital y **lo vendido desde siempre** (piezas, dinero que entró y costo), además del mes. No requiere cambiar las reglas de Firebase.

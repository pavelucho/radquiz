# RadQuiz

Casos radiológicos para residentes, en vivo (tipo Kahoot) y en práctica individual. Gratis, sin cuentas y en español.

**Manual de uso** (residentes, presentadores, autores, revisores y coordinador): [manual.html](manual.html), en línea en
https://radquiz-shpn2.firebaseapp.com/manual.html

El plan completo está en el documento del proyecto; este archivo explica el repositorio.

## Estructura

```
schema/                     JSON Schema del formato (paquete, caso, fuentes)
tools/validar               validador; no necesita instalar nada
tools/aprobar               publica y sella casos desde archivos (flujo con Git)
tools/traer_publicaciones   baja a temas/ lo que el coordinador publicó en el estudio
tools/config.json           límites de imagen, sitios bloqueados y umbrales
docs/guia-estilo-ia.md      cómo escribir casos (para personas y para la IA)
temas/<segmento>/<tema>/    un paquete por tema:
    paquete.json              metadatos, catálogo de imágenes y casos
    fuentes.json              artículos o casos citados, con licencia verificada
    img/                      imágenes JPG (lado mayor ≤ 1600 px, ≤ 250 KB)
    REVISION.md               cambios y pendientes para el revisor (opcional)
index.html, practica.html   app estática: lista de temas y práctica individual
manual.html                 manual de uso para cada papel
sala.html                   sala en vivo (presentador y jugadores)
tablero.html                tablero por equipos en el proyector, al estilo Jeopardy, sin celulares
tabu.html                   Tabú radiológico: describir la figura sin las palabras prohibidas, con un solo aparato
estudio.html                estudio web: crear, revisar, aprobar y publicar cuestionarios
app/                        código de la app; app/firebase-config.js apunta al proyecto de Firebase
app/areas.js                áreas de cada segmento: la lista cerrada con que se clasifica cada caso
app/zip.js                  leer y armar .zip en el navegador, sin librerías
app/importar.js             comprimir figuras y abrir un cuestionario entero venido en un .zip
app/estilos.css             diseño de toda la web: fichas de color y tipografía al principio, componentes debajo
app/avance.js               avance de la práctica, solo en el dispositivo (localStorage): respuestas y tanda en curso
app/ajustes.js              en el celular, los controles de la práctica y la lectura plegados tras un botón que los resume
app/tablero.js              lógica del tablero (grupos, columnas, casos parecidos, apuestas), sin pantalla ni Firebase
app/diapositivas.js         diapositivas de enseñanza de un caso, armadas con lo que el caso ya trae
app/catalogo.js             temas publicados y sus casos para los juegos de varios temas (tablero y Tabú)
app/cuestionario.js         cuestionarios armados por segmento, área o búsqueda: criterio, índice de casos y filtro
app/plantilla-tablero.js    un tablero ya armado (plantilla): guardar, enlace, instrucciones para la IA y comprobación
app/tabu-logica.js          lógica del Tabú (qué casos son carta, palabras prohibidas, mazo), sin pantalla
app/marca.svg               ícono y favicon: la Q del tomógrafo (anillo del gantry y mesa)
app/marca-texto.svg         logotipo «RadQuiz» con esa Q; los dos los dibuja tools/dibujar_marca
app/fuentes/                Atkinson Hyperlegible Next y Mono (licencia OFL), alojadas en el sitio y no en Google Fonts
database.rules.json         reglas de seguridad de la sala en vivo (Firebase Realtime Database)
firebase.json, .firebaserc  despliegue de reglas y acceso anónimo con la CLI de Firebase
tools/construir_sitio       arma _site/ con solo los casos publicados
tools/dibujar_marca         rehace app/marca.svg y app/marca-texto.svg (necesita fonttools y uharfbuzz)
```

`referencia/` (prototipo y respaldo del piloto) queda solo en la computadora del autor: no se sube.

## En línea

- Web: https://radquiz-shpn2.firebaseapp.com/, la dirección oficial porque es la que entra en la red del hospital
  (Firebase Hosting, plan Spark; `radquiz-shpn2.web.app` es el mismo sitio). El QR y la dirección del lobby de la sala
  apuntan siempre a ella (`URL_OFICIAL` en `app/comun.js`), salvo en una copia de ensayo local. Es la
  única: la red del hospital bloquea GitHub por IP, y Firebase pasa. Se despliega con `tools/desplegar web`, que arma
  `_site` con `tools/construir_sitio` y lo sube. Lo publicado en el estudio sale al instante, sin desplegar.
- `.github/workflows/publicar.yml`, en cada `git push` a `main` y cada pocas horas: archiva en `temas/` lo publicado
  en el estudio (un tema que no pasa el validador queda fuera, sin frenar nada), despliega la web si el repositorio
  tiene el secreto de Firebase (ver más abajo; el papel que hace falta es «Firebase Hosting Admin») y deja en
  `pavelucho.github.io/radquiz` solo una redirección a la misma ruta en Firebase (`redireccion/index.html`), para los
  enlaces viejos.
- **A la web solo salen los casos en estado `publicado`.** Los borradores quedan en el repositorio, pero no en el sitio.
- La sala en vivo usa Firebase Realtime Database (plan Spark gratis, proyecto `radquiz-shpn2`, us-central1) solo para
  el estado de cada sala. Si se cambian las reglas: `tools/desplegar reglas`.

## Estudio web (camino normal)

`estudio.html` permite crear, revisar y publicar cuestionarios sin Git y sin terminal:

1. Cada persona entra con su cuenta de Google y queda de alta como autora. Ser **revisor** (poner el sello) lo
   concede el coordinador.
2. El autor completa fuente (con búsqueda por DOI), sube las imágenes (se comprimen en el navegador) y genera los
   casos **con la IA que prefiera**: el estudio arma un texto para copiar y pegar, y lee la respuesta en JSON.
   No se conecta a ningún proveedor de IA.
3. El autor publica cuando el validador no marca errores. Los casos salen **sin verificar**. Las figuras se suben al
   **Google Drive del autor** (carpeta «RadQuiz · título», compartidas con «cualquiera con el enlace», permiso
   `drive.file`) y la ficha de cada imagen guarda solo el id del archivo (`drive`). Antes de publicar, el autor marca
   una declaración de que puede compartirlas y responde por ellas; queda en `publicacion/<tema>/declaracion`. Así
   quien aloja las figuras es quien las publica, no el proyecto (`app/drive.js`).
4. Cualquier radiólogo con papel de revisor verifica los casos que quiera, incluidos los suyos (en su tema, botón
   «Verificar casos»); el sello lleva su nombre y su fecha, y se retira solo si el autor cambia ese caso y vuelve a
   publicarlo.
5. El tema aparece en la web al instante: `app/publicado.js` lee de la base los nodos públicos `indice_publicado`,
   `publicacion` y `verificacion`, y la portada, la práctica y la sala los usan sin esperar a ningún proceso.
6. Por su cuenta, `.github/workflows/publicar.yml` ejecuta `tools/traer_publicaciones`, que baja lo mismo al
   repositorio y lo valida tema por tema. Las figuras que están en Drive no se copian: la web las pide a la API de
   Drive con la clave del sitio (`claveDrive` en `app/firebase-config.js`, que en Google Cloud tiene que tener
   permitida la API de Google Drive). En práctica hay filtro «solo verificados»; la sala en vivo usa verificados por
   defecto. Cualquiera puede reportar un error desde la web (`reportes/`), y eso pone el caso al principio de la cola.

Los borradores viven en Firebase (`estudio/`, `estudio_img/`); lo publicado queda además en el repositorio, que es el
historial. Las reglas de `database.rules.json` definen qué puede hacer cada papel. `publicacion_img/` es de antes de
Drive: ya no admite escrituras, solo borrarse, y la web la lee únicamente para temas que no se han vuelto a publicar.

### Claude con el estudio (servidor MCP)

`tools/mcp/servidor.mjs` deja que Claude Code (o cualquier cliente MCP) maneje el estudio en línea: leer temas,
casos y lecturas, corregirlos, crear un tema desde una carpeta como las de `temas/`, arreglar la fuente, buscar y tapar texto pegado en las figuras, publicar y comprobar lo publicado.
Está registrado en `.mcp.json`; Claude Code lo ofrece al abrir el proyecto. Sin dependencias: Node ≥ 20 y, para las
figuras, `tools/mcp/imagen.swift` (OCR de Vision y CoreGraphics de macOS), que se compila solo la primera vez.

- **Entra como el autor, nunca con una cuenta de servicio.** `sesion_iniciar` abre una página en `localhost` (dominio
  autorizado en Firebase Auth) y la persona entra con Google. Las reglas de la base valen igual que en el navegador.
  El token de renovación de Firebase queda en `~/.config/radquiz-mcp/sesion.json` (permiso 600); el permiso de Drive
  dura una hora y vive solo en memoria.
- **Usa la lógica de la app**, no una copia: `app/validacion.js` (validar, `aPaquete`), `app/instrucciones-ia.js`
  (correcciones con `leerRespuestaIA` y `planDeCarga`) y `app/drive.js` (subir figuras). El texto de la declaración
  se lee de `app/estudio.js`.
- **Lo que escribe simula por defecto** (`tema_importar`, `casos_corregir`, `lecturas_corregir`, `casos_dificultad`, `casos_clasificar`, `fuente_guardar`, `tema_titulo`, `imagen_tapar`, `imagen_reemplazar`, `serie_armar`):
  muestra qué cambia —y la figura resultante— antes de guardar con `simular: false`.
- **Publicar exige la declaración de la persona.** `tema_publicar` con `declaracion_aceptada: false` devuelve el texto;
  solo pasa en `true` si la persona la acepta en el chat. No publica con errores del validador.
- **No borra ni verifica.** Borrar un tema, quitarlo de la web y poner el sello de verificado se siguen haciendo en el
  estudio: son decisiones de una persona.

Herramientas: `sesion_iniciar`, `sesion_estado`, `temas_listar`, `tema_leer`, `tema_importar`, `casos_leer`, `lecturas_leer`,
`tema_validar`, `casos_corregir`, `lecturas_corregir`, `casos_dificultad`, `casos_clasificar`, `fuente_guardar`, `tema_titulo`,
`imagen_ver`, `imagenes_buscar_texto`, `imagen_tapar`, `imagen_reemplazar`, `serie_armar`, `tema_publicar`, `publicacion_comprobar`,
`tablero_casos`, `tablero_guardar` y `tableros_listar`. `serie_armar` convierte una figura en una serie corte a corte o un cine (ver «Series» abajo). Para armar un tablero con IA: `tablero_casos` da los casos candidatos (por segmento, área, texto o
temas), las reglas y el formato; la IA arma el JSON y `tablero_guardar` lo comprueba contra lo publicado (simula por
defecto), lo guarda en `tableros/` para el grupo y devuelve un enlace que lo abre. `casos_leer` devuelve los casos en el mismo formato que
recibe `casos_corregir`, así que una corrección es leer, editar y devolver. `casos_dificultad` pone el nivel, su motivo
y `requiere_opciones` (directo o desde un JSON local) sin tocar el texto, así que no quita sellos; `casos_clasificar`
pone la clasificación segmento → área de la misma manera. Las dos aceptan también ids de lecturas (en ellas no hay
`requiere_opciones`).

- **Lecturas.** `temas_listar` y `tema_leer` las cuentan y las listan junto a los casos (con `completo`, enteras), y
  `tema_validar` da sus problemas. `lecturas_leer` las devuelve en el formato que recibe `lecturas_corregir`
  (`{"lecturas": [...]}`; las figuras por `ref`, el id de la figura, o por el nombre de `figura`), que reemplaza cada
  una por su id: simula por defecto y dice qué campos cambian y cómo queda el validador. Si `clasificacion` o
  `dificultad` no vienen, se conservan. Cambiar el contenido pone `actualizado` y retira el sello; cambiar solo la
  clasificación o la dificultad, no. `tema_publicar` sube también las figuras de las lecturas y escribe el índice con
  `entradaIndice()` (casos y lecturas contados aparte); `indice_casos` sigue siendo solo de casos.
  `publicacion_comprobar` compara también las lecturas.
- **Importar una carpeta** (`tema_importar`): crea un cuestionario nuevo desde una carpeta con la forma de `temas/`
  (`paquete.json`, `fuentes.json`, `img/`), igual que «Subir un .zip»: a nombre de quien está conectado, en
  preparación, con casos, lecturas, fichas y figuras en `estudio_img/` como JPEG de lado mayor ≤ 1600 px y ≤ 250 KB (la
  que ya cumple pasa tal cual; la que no, la rehace `imagen.swift` y queda marcada `comprimida`/`redimensionada`). Una
  sola fuente por carpeta, y nada fuera de `img/`. Simula por defecto: id, título, cuántos casos, lecturas y figuras,
  las que faltan, el validador y el peso. Nunca sobrescribe un tema que existe (`id` permite elegir otro). Escribe por
  tandas atómicas (el tema con meta, fuente y fichas; casos y lecturas de a ~1 MB; figuras de a ~4 MB) y deja
  `meta/importacion` con la huella de `paquete.json` y `fuentes.json` hasta terminar: si se corta, la misma llamada
  con la misma carpeta y el mismo id sigue donde quedó. Probado con 246 lecturas y 1335 figuras (33 MB, 13 escrituras)
  contra una base simulada.

### Clasificación: segmento → área

El segmento del paquete decide su carpeta y dónde sale en la portada. Además, cada caso lleva `clasificacion`: una o
más parejas `{ "segmento", "area" }`, la principal primero, porque un caso puede ser de varios segmentos (una
displasia de cadera es musculoesquelético y pediatría). Sin la clave, el caso es del segmento del paquete, sin área.

- Las áreas son una lista cerrada por segmento en `app/areas.js`. De ahí las toman el estudio, las instrucciones
  para la IA y `tools/validar`, que lee ese mismo archivo: por eso lo que va detrás de `AREAS =` tiene que ser JSON
  estricto. Un área nueva es una línea; un id en uso no se cambia ni se borra. Un segmento sin áreas admite casos
  igual, sin área.
- Un área que no está en la lista es error; una pareja sin área, en un segmento que tiene áreas, es aviso.
- Lo que escriba la IA se normaliza al cargarlo («Musculoesquelético», «MSK» y «Muñeca y mano» valen). Lo que no
  se reconoce queda fuera y el estudio lo dice.
- En el paso 3, el panel **Clasificación** resume cuántos casos hay en cada segmento → área y agrega o quita una
  pareja a todos los casos marcados de una vez. Cambiar la clasificación, ahí o en el formulario del caso, no
  retira el sello de verificado: el sello cubre lo que el radiólogo revisó.

### Buscador y cuestionarios armados

La portada busca por texto (diagnóstico, signo, título) y filtra por segmento y área, con cuántos casos hay en cada
uno; lo que coincide se practica junto, se presenta en una sala o se juega en el tablero (`?segmento=…&area=…&q=…`
en `practica.html`, `sala.html?crear=1` y `tablero.html`). La regla es una sola, `coincide()` en
`app/cuestionario.js`: el segmento y el área valen en cualquier pareja del caso, y las palabras se buscan en las
etiquetas, el subtema, la respuesta, el título del tema y los nombres de segmento y área. Nunca se muestran
enunciados ni respuestas en los resultados.

- **Índice de casos.** Al publicar, el estudio y `tema_publicar` escriben `indice_casos/<tema>` (`{ version, casos:
  { <id>: { c, n, e, t, r } } }`: parejas, nivel, etiquetas, subtema y respuesta), de lectura pública; el sitio trae
  lo mismo en `temas/indice_casos.json` (`tools/construir_sitio`). Vale el que tenga la versión del tema. Un tema sin
  índice se carga entero cuando hace falta. Quitar un tema de la web o borrarlo borra también su índice.
- **Práctica.** Cada caso guarda su avance en la clave de su tema; la tanda del cuestionario armado va en
  `radquiz.avance.v1:mezcla:<criterio>`, que la portada no lista. Los ids pasan a ser `<tema>/<caso>` y la tanda sale
  mezclada.
- **Tableros guardados.** Un tablero armado es una «plantilla» (`app/plantilla-tablero.js`): claves `<tema>/<caso>`
  por columna, dobles, final, categoría, casos para comparar y opciones de la partida. Se guarda en el navegador
  (`radquiz.tableros.v1`), para el grupo en `tableros/<id>` (lectura pública; escriben quienes tienen papel en el
  estudio, desde tablero.html con la sesión de Google del estudio o desde el MCP; reemplaza o borra su autor o un
  coordinador) o viaja entero en un enlace `tablero.html#t=…` (deflate + base64url). La misma plantilla es lo que se
  le pide a la IA, en la web («Armar con IA», cualquier IA) o con el MCP.
- **Sala de varios temas.** `info.temas` (lista de rutas) e ids `<tema>:<caso>` en `info.casos` y `info.orden`
  (`/` no vale en una clave de Firebase); `info.tema` sigue siendo el primero, para que las reglas y las salas de un
  tema no cambien.

### Dificultad y modo sin alternativas

Cada caso puede llevar `dificultad` (`{ nivel 1–4, motivo, por }`) y `requiere_opciones`. La dificultad es interna:
el residente no la ve y el tablero ordena con ella las filas. Se asigna por el contenido y la bibliografía, con el
currículo europeo de la ESR como referente (rúbrica en `docs/guia-estilo-ia.md`), nunca por cuántos aciertan. Sin
ella, el caso cuenta como nivel 2 y el validador solo avisa. `requiere_opciones: true` marca los enunciados que no se
contestan con las opciones tapadas: en el modo sin alternativas salen con sus opciones. Las dos son metadatos, como la
clasificación: el panel «Dificultad y modo sin alternativas» del paso 3 las cambia en bloque y no retira sellos.

Una respuesta de la IA que llega cortada (los chats tienen un límite de largo) ya no se pierde: el estudio carga los
casos que llegaron enteros y ofrece el pedido para que la IA siga. Las instrucciones le piden cerrar el JSON en un
caso completo y marcar `"faltan": true` cuando no le caben todos.

### Un cuestionario entero en un `.zip`

El estudio sube y baja un tema completo —texto e imágenes— en un solo archivo, con la misma forma que una carpeta de
`temas/`: `paquete.json`, `fuentes.json` e `img/`. Un `.zip` hecho en el Finder o en Windows lleva todo dentro de una
carpeta; ese nivel se ignora, igual que la basura de `__MACOSX`.

- **Subir un .zip** (portada del estudio): lo lee, lo valida y enseña las figuras antes de crear nada. El tema se
  crea siempre **en preparación** y a nombre de quien lo sube; las imágenes se vuelven a comprimir aquí, así que el
  límite de 1600 px y 250 KB lo pone el estudio y no quien armó el archivo. Un `.zip` con más de una fuente se
  rechaza: en el estudio cada cuestionario tiene una sola, y las figuras de los otros artículos saldrían con el
  crédito equivocado. Uno por artículo.
- **Descargar .zip** (paso 4): lo mismo que se publica, listo para volver a subirlo, mandarlo a `temas/` por Git o
  guardarlo antes de borrar el tema.
- **Instrucciones para la IA**, en la portada junto a «Subir un .zip» (y también en «Nuevo cuestionario»), da el
  texto para una IA que sepa ejecutar código:
  saca las figuras del PDF y devuelve el `.zip` armado. El prompt (`instruccionesPaquete()`) va en el orden en que
  se trabaja y lo principal es la pregunta de imagen, al estilo de los bancos de casos tipo RadPrimer: la IA **mira
  cada figura** antes de escribir (rótulos, esquemas o fotos que delatan la respuesta), el enunciado dice dónde mirar
  y no qué hay, y cada caso pasa dos pruebas, la de la imagen tapada y la de las opciones solas. El prompt del
  estudio comparte esos bloques. Después repite las reglas del esquema —enums de segmento, modalidad y licencia,
  patrones de id, límites de imagen— y termina con un **comprobador en Python que la IA tiene que correr antes de
  entregar**: abre su propio `.zip` y no da el visto bueno hasta que todo cuadra. Sus ✗ bloquean —también un panel o
  una marca que el enunciado nombra y la ficha no tiene, menos del 70 % de casos de imagen o de dos por figura, dos
  preguntas de una figura con la misma respuesta y las pistas del enunciado, comparadas por la raíz de la palabra—;
  sus ⚠ señalan lo que hay que releer: enunciados que describen lo que se ve o pasan de 250 caracteres, opciones
  largas, una figura en la respuesta de varios casos. Los enums salen de `SEGMENTOS`, `MODALIDADES` y `LICENCIAS`,
  así que el prompt no se desincroniza del formato.
- Aun así hay que mirar las figuras una por una antes de crearlo: una IA puede partir una figura en paneles
  sueltos, y las licencias ND no permiten obras derivadas. Eso el comprobador no lo puede ver.
- Leer y escribir `.zip` es `app/zip.js`: usa `DecompressionStream` del navegador, sin dependencias. Al escribir
  guarda sin comprimir (un JPEG ya está comprimido), y el archivo lo abren `unzip`, el Finder y `zipfile` de Python.

### Borrar

El autor borra sus cuestionarios desde el estudio (botón **Borrar** de cada tarjeta, o el paso 4) y el coordinador
puede borrar cualquiera. Hay que escribir `BORRAR` en el aviso, que dice antes cuántos casos, imágenes, sellos y
reportes se pierden. El borrado quita `publicacion/`, `publicacion_img/`, `verificacion/`, `reportes/`,
`estudio_img/` y `estudio/` en ese orden —las reglas dan permiso mirando `estudio/<tema>/meta/autor_uid`, así que el
tema se quita al final— y deja `indice_publicado/<tema>` marcado como `retirado`, que es lo que hace que desaparezca
de la web al instante y que `tools/traer_publicaciones` borre su carpeta de `temas/`. Si quien borra es el autor, la
carpeta de Drive de sus figuras va a la papelera de su Drive; si es el coordinador, las figuras siguen en el Drive
del autor.

Para que deje de verse en la web sin perder nada está **Quitar de la web** (coordinador, paso 4): eso sí se deshace.
Las figuras siguen en el Drive del autor hasta que él las borre.

**Las reglas hay que desplegarlas** para que el estudio pueda escribir `indice_publicado`. Si no están,
publicar sigue funcionando: el tema aparece cuando el workflow lo baje.

`.github/workflows/reglas.yml` las despliega solo cuando cambia `database.rules.json`, si el repositorio tiene el
secreto `FIREBASE_SERVICE_ACCOUNT` (JSON de una cuenta de servicio con el papel «Firebase Realtime Database Admin»,
que es lo recomendado; **no** «Firebase Rules Admin», que es de Firestore y Storage) o `FIREBASE_TOKEN` (lo que
imprime `firebase login:ci`, más rápido pero vale por toda la cuenta). Para que `publicar.yml` despliegue también la
web, la misma cuenta necesita además el papel «Firebase Hosting Admin».
Sin secreto los workflows avisan y no fallan, y queda el camino a mano: `tools/desplegar reglas` y
`tools/desplegar web`, que fuera de GitHub usan la sesión de la CLI de Firebase si no hay credencial.

## Sala en vivo

1. El presentador abre `sala.html`, pulsa «Crear sala», elige tema y tiempo, y proyecta el código de 4 letras.
2. Los residentes abren la web en el celular, escriben el código y su nombre. No hay cuentas: cada navegador recibe
   una identidad anónima de Firebase.
3. Puntaje: 900 por acierto + hasta 100 por rapidez (`PUNTOS_ACIERTO` y `PUNTOS_RAPIDEZ` en `app/sala.js`), con la
   hora del servidor. En un caso la rapidez mueve como mucho 100: para compensar un acierto de diferencia hay que
   haber sido más rápido en unos diez casos. Hasta el 2026-10-05 era 500 + hasta 500, y premiaba el reflejo. Una respuesta por pregunta.
4. Al cerrar la sala se borran nombres, respuestas y puntajes. Las salas abandonadas se borran solas después de 24 h,
   cuando alguien crea una sala nueva.

### Ambiente, rachas, avatares y equipos

- `app/efectos.js`: sonidos suaves sintetizados con WebAudio (notas de seno y triángulo, como marimba o campanita, a
  volumen bajo; sin archivos), solo en el proyector y con botón «Sonido»
  (`localStorage` `radquiz.sonido`); vibración en el celular (Android) y la captación del final en un canvas
  (`captacion()`, cuentas que se acumulan alrededor del ganador, como en una gammagrafía).
- `app/movimiento.js`: el botón «Animaciones», de cada aparato (`localStorage` `radquiz.movimiento`, `si`/`no`; sin
  elección vale «reducir movimiento» del sistema). Pone `<html data-movimiento>`; cada página lo pone antes en el
  `<head>` con el mismo criterio. Con `no`, `app/estilos.css` apaga todo y el código que anima con JavaScript pregunta
  `movimientoActivo()`. Animaciones propias: adquisición (lobby), marcar el hallazgo (revelado y práctica),
  reconstrucción (podio) y captación (final).
- `app/transiciones.js`: las transiciones dentro de una página. `transicion()` (View Transitions, con respaldo en CSS)
  para la práctica, la lectura y el tablero; `entrada()` (solo la entrada, en el momento) para la sala, el Tabú y el
  estudio. Entre páginas lo hace el navegador con `@view-transition` (`app/estilos.css`, sección «transiciones»).
- Revelado con suspenso: `.suspenso` en `#app` y `--pasado`, así la animación sigue donde iba si la pantalla se
  redibuja. Podio del final con `PODIO_TIEMPOS`.
- `app/premios.js` (sin pantalla): racha ×1,5 desde el 3.º acierto seguido, bono de 200 a quien acierta solo (con 3 o
  más respuestas), datos del revelado, títulos del final y equipos. El presentador escribe al revelar
  `stats/<uid>` (racha, mejor racha, aciertos, segundos, fallos, «kamikaze») y `premio/<uid>` (lo que ganó en el caso),
  y al terminar `titulos/<uid>`.
- `app/avatares.js`: 12 avatares de pixel art de radiología (cráneo, hueso, cerebro, pulmones, columna, riñón, placa
  de tórax, imán de RM, tomógrafo, ecógrafo, contraste y la mano de Röntgen), 10 × 10, en SVG (no emojis: Chrome en
  Windows 7 no los muestra), en
  `jugadores/<uid>/avatar`; el celular recuerda el último (`radquiz.avatar`).
- Equipos: `info.equipos` (`anio` o 2–4) y `jugadores/<uid>/equipo`, que las reglas solo dejan cambiar en el lobby. Se
  compara el promedio por persona.

Las reglas (`database.rules.json`) impiden que un jugador cambie el estado, toque puntajes, escriba por otro, responda
dos veces, responda fuera de tiempo o lea las respuestas ajenas antes de revelarlas; en supervivencia, también que
responda un eliminado fuera de una ronda de rescate.

### Supervivencia

Modo de la sala (`info.modo`: `supervivencia` o `rescate`; sin la clave, clásico). La lógica, sin pantalla ni Firebase,
está en `app/supervivencia.js`.

- Una vida: quien falla o no responde queda en `eliminados/<uid>` (el índice del caso). Si fallan todos los que seguían
  en pie, no cae nadie (`estado.salvados`). Gana el último en pie.
- `armarSecuencia` elige los casos al azar y los ordena por `dificultad`. Con rescate, cada 3 casos va uno de rescate
  (los de nivel más bajo, de los que sobran; si no sobran, se ceden casos principales) y nunca en el último tercio;
  sus posiciones van en `info.rescates` y la ronda lleva `estado.rescate`.
- En un rescate responden todos; el eliminado que acierta sale de `eliminados` y queda en `rescatados/<uid>` (una vez
  por persona). Un rescate sin nadie que pueda volver se salta, y la partida no termina mientras quede uno con alguien
  que pueda volver.
- Vidas, solo con rescate: `info.vidas` (1 a 3; sin la clave, 1). `fallos/<uid>` cuenta los corazones perdidos y
  `tocados/<uid>` dice en qué caso se perdió el último (para anunciarlo); se cae al perder el último, y quien vuelve
  en un rescate queda con uno (`fallos = vidas − 1`). Corazones en pixel art (`--i-corazon` en `app/estilos.css`).
- `info.empezo` es cuándo se pulsó Empezar: el presentador marca como eliminado a quien entra después.
- Todo lo escribe el presentador al revelar (igual que los puntajes).

Para ensayar con casos sin publicar: correr el sitio en la computadora y marcar «Incluir casos sin publicar» al crear
la sala. Los jugadores tienen que abrir esa misma dirección (misma red Wi-Fi: `python3 -m http.server 8000 --bind 0.0.0.0`
y la IP de la computadora).

## Lectura de casos

`lectura.html` + `app/lectura.js`: casos para leer enteros, como en los libros de casos (Radiology Case Review Series).
Es un contenido aparte de los casos de opción múltiple: `lecturas` en `paquete.json`, con su esquema
`schema/lectura.schema.json`, y la sala clásica, el tablero y el Tabú no las usan.

1. **Página 1**: el encabezado clínico de una línea, las figuras limpias y **todas las preguntas a la vez** (1 a 8;
   en el libro, 5), cada una con su casilla. Escribir es opcional; lo que enseña es comprometerse antes de mirar. Si no
   se escribió nada, el primer «Pasar la página» solo lo avisa.
2. **Pasar la página** es una sola vez y sin vuelta atrás, ni siquiera recargando: lo escrito queda congelado.
3. **Página 2**: el diagnóstico (`tema`), las figuras anotadas con su `leyenda` en español (las limpias quedan en un
   desplegable) y, por pregunta, tu respuesta al lado de la de la fuente. En la de hallazgos se marcan los
   `puntos_clave` que se dijeron, y eso sugiere la nota. En las que tienen `aceptadas`, la app avisa si lo escrito
   coincide (sin tildes, con alguna errata; `coincidencia()` en `app/lectura-vista.js`), pero la nota la pone quien
   lee: completa (1), parcial (½) o no (0). Cierran la discusión (`explicacion`) y las `perlas`.
4. **Avance**, solo en el dispositivo (`radquiz.lectura.v1:<tema>`, en `app/avance.js`): el puntaje de cada lectura
   y la tanda en curso, con las páginas ya pasadas. «Las que fallé» son las de menos del 60 %. Orden: como el libro, de
   lo básico a lo avanzado (por la `dificultad` interna, que no se muestra) o al azar.
5. **Proyectar** (`?proyectar=1`): sin casillas ni notas, letra grande, y en la página 2 cada respuesta se muestra
   cuando el presentador quiere (teclas 1–8, A todas).
6. **Con celulares** (`lectura-vivo.html` + `app/lectura-vivo.js`): «Abrir a los celulares» desde el proyector crea
   una sesión en `lecturas_vivo/<código>` (reglas propias en `database.rules.json`; el código no choca con el de una
   sala, y la casilla de la portada lleva a las dos). Cada residente escribe sus respuestas; al pasar la página, el
   proyector muestra por pregunta lo que dijo la sala, agrupado y sin nombres, y el presentador marca qué grupos valen
   (lo que coincide con una aceptada sale sugerido). No hay puntaje ni ranking.

Reglas del formato (validador y estudio): ni el encabezado ni las preguntas pueden decir el `tema` ni una respuesta
aceptada del diagnóstico (todo se ve antes de pasar la página); `puntos_clave` obligatorios en `hallazgos` y `aceptadas`
en `diagnostico`; al menos una figura en la página 1; las anotadas llevan leyenda propia; ids únicos frente a los casos.

## Tablero por equipos

`tablero.html` es un juego por categorías, al estilo Jeopardy, para proyectar en clase sin celulares: los equipos
eligen casilla y responden en voz alta, y el presentador marca quién acertó. Solo lee lo publicado (como la práctica),
así que no depende de la sala en vivo ni de sus reglas.

1. El armado propone las columnas: por el área de `clasificacion` si hay varios temas clasificados, si no por lo que va
   antes de « · » en el `tema` de cada caso (los grupos chicos se juntan hasta llenar una columna), y si no, un tema
   por columna. El presentador las renombra, junta o cambia, y elige casilla doble, ronda final y casos para comparar.
   Dentro de cada columna el valor sube con la `dificultad` (3 filas: niveles 1-2-3; 4: 1-2-3-4; 5: 1-2-2-3-4; si no
   hay un caso de ese nivel, el más cercano). La casilla doble prefiere los niveles 3 y 4, y la final el más alto.
   «Alternativas»: a pedido (tecla O, como antes), nunca (se responde sin ellas; los casos con `requiere_opciones`
   las muestran solos y el armado los evita) o siempre a la vista.
2. Puntaje: acierto +valor; error −valor (se puede desactivar; en la casilla doble siempre se pierde lo apostado).
   Casilla doble: apuesta hasta el puntaje propio o el valor más alto del tablero. Final: apuesta hasta el puntaje.
3. Después de cada casilla, diapositivas armadas con lo que el caso ya trae: respuesta con la figura y sus `marcas`,
   la explicación con la misma figura al lado, «Compárelo» (hasta dos casos parecidos que quedaron fuera del tablero)
   y la perla. Una figura que usa otra casilla sin jugar sale sin la lista de marcas, o no sale si es de las que se
   muestran solo al responder: así la enseñanza no adelanta respuestas.
4. La partida se guarda en `localStorage` del navegador que proyecta, con «Deshacer» para cada paso.

## Tabú radiológico

`tabu.html` + `app/tabu.js`: por equipos y con un solo aparato. Quien describe ve la figura y el diagnóstico y su
equipo lo adivina sin oír las palabras prohibidas. Como el tablero, solo lee lo publicado y guarda la partida en
`localStorage` (`radquiz.tabu`).

1. Cartas (`esCarta` en `app/tabu-logica.js`): casos de `tipo` imagen con figura y una respuesta de hasta 5 palabras
   con significado, que no sea un grado, un tipo, sí/no, una cifra o una oración. Una carta por respuesta distinta.
   Con los temas de `temas/` salen 407 de 498 casos.
2. Prohibidas: todas las palabras de la respuesta y, hasta cinco, las de `etiquetas` y la parte del `tema` después de
   « · ». Dos palabras con las mismas 5 primeras letras cuentan como una; las modalidades y los rótulos genéricos
   («RM», «diagnóstico», «anatomía») no se prohíben.
3. Puntaje: adivinaron +1, tabú −1, pasar 0 (la carta vuelve al fondo). La carta en juego al sonar va al repaso como
   «Sonó el tiempo» y al fondo del mazo; en el repaso se puede contar.
4. Repaso: cada carta con su figura y la primera viñeta de la explicación (la de «**Hallazgos:**»), y el resultado se
   corrige ahí.

## Validar

```bash
tools/validar
```

Con Python 3.9 o superior basta (viene en macOS). Otras opciones:

- `tools/validar temas/torax/mi-tema`: solo esa carpeta.
- `tools/validar --estricto`: los avisos también cuentan como errores.
- `tools/validar --indice`: si no hay errores, escribe `temas/indice.json`, que la app usa para listar los temas.

**Error** es algo roto o prohibido: formato, imagen que falta o pesa demasiado, respuesta fuera de rango, HTML en los
textos, fuente de un sitio bloqueado, figura ND modificada. **Aviso** es algo pendiente o
sospechoso: en un borrador lo pendiente es aviso, y en un caso publicado pasa a ser error. El sello de verificación no
es obligatorio para publicar: un caso publicado sin `revisor` sale como «sin verificar».

También avisa si la correcta es la opción más larga en más de un tercio de los casos, si las respuestas se concentran en
una letra, si una imagen trae metadatos EXIF o si un caso de concepto tiene una imagen decorativa en la pregunta.

## Decisiones de formato

1. **Markdown limitado, no HTML**, en enunciados, opciones, explicaciones y perlas: `**negrita**`, `*cursiva*` y listas.
   Es seguro de mostrar y se lee bien al revisar cambios en GitHub.
2. **Catálogo de imágenes por paquete.** Cada imagen tiene una ficha (leyenda textual, paneles, marcas,
   modificaciones) y los casos la citan por su id. En la ficha, una clave ausente significa «pendiente» y `null`
   significa «la fuente no lo indica».
3. **`evidencia` en cada caso:** página y frase textual de la fuente. Hace que revisar tome segundos y evita que la IA
   invente.
4. **La validación depende del estado.** En borrador se permite lo pendiente. En publicado se exigen ficha completa,
   evidencia y licencia verificada. El `revisor` es opcional: es el sello, y siempre queda registrado quién lo puso
   (puede ser el propio autor si también es radiólogo).
5. **La app baraja las opciones** (`"barajar": false` si el orden importa). Por eso el reparto de letras pesa menos
   que el largo de las opciones.
6. **Id único en todo el repositorio:** `<paquete>/<caso>`.

## Agregar un tema con Git (camino alternativo)

Para quien prefiera archivos; el camino normal es el estudio web.

1. Crear `temas/<segmento>/<id>/` con `paquete.json`, `fuentes.json` e `img/`, siguiendo `docs/guia-estilo-ia.md`.
2. Correr `tools/validar` hasta que no haya errores.
3. Proponer el cambio en GitHub. Para publicarlos y sellarlos:
   `tools/aprobar <carpeta> --revisor <usuario> --nombre "Dra. X" --todos` (o `--casos id1,id2`).
4. Al aceptar la propuesta en `main`, la web se actualiza sola. Paso a paso en el manual.

## Probar la app en la computadora

```bash
python3 -m http.server 8000
```

Luego abrir `http://localhost:8000`. Para ver los borradores, como en la revisión:
`http://localhost:8000/practica.html?tema=cabeza-cuello/atm-rm-lopezramirez2024&revision=1`.

## Licencias

Cada imagen conserva la licencia de su fuente, indicada en `fuentes.json` y en el crédito que muestra la app. Las
figuras con licencia ND no se recortan ni se anotan. La licencia del código y la de los textos propios aún no se decide.

## Series corte a corte y cines

Una figura puede ser una **serie** (TC, RM: se recorre corte a corte) o un **cine** (ecografía, angiografía,
fluoroscopía: se reproduce), como los casos de Radiopaedia. La ficha lleva `serie` (`schema/paquete.schema.json`):
`tipo` (`cortes` o `cine`), `cortes`, `por_bloque`, `columnas`, `lado` (ancho y alto de cada corte), `clave` (el corte
que es la figura normal de la ficha), `fps` (cine) y los bloques: `bloques` (nombres de archivo) y `bloques_drive`
(ids en el Drive de quien publica). Cada bloque es un JPEG con hasta 16 cortes en cuadrícula: 80 cortes son 5
descargas y no 80 (Drive corta con un 403 a quien pide muchas figuras seguidas).

- **Toda página que muestra la figura la muestra como serie sin cambiar nada**: `cargarPaquete` registra las series
  (`registrarSeries()` en `app/serie.js`) y `activarSeries()`, que llama `activarAmpliacion()`, monta el visor sobre el
  mismo `<img>` del corte clave. Mientras nadie la toca es una figura fija y no baja nada más (en la sala, el wifi del
  hospital). Al primer gesto baja el bloque del corte clave y después los demás, del más cercano al más lejano; los
  cortes se cortan en un canvas (Drive sirve las figuras con CORS) y se muestran como `blob:` en el mismo `<img>`.
  Como mucho 4 series en memoria.
- **Controles**: una barra a la derecha de la figura (arrastrarla, o ↑ ↓ RePág AvPág Inicio Fin con el foco), la rueda
  del ratón sobre la figura y «n/N» arriba; el cine tiene ▶ y nunca arranca solo. Ampliada (`app/ampliar.js`):
  arrastrar arriba y abajo recorre (con la figura ajustada), la rueda recorre y Ctrl + rueda acerca, las flechas
  recorren, Espacio reproduce el cine. En miniaturas de menos de 120 px no hay controles.
- **Se arman** con `serie_armar` (MCP) y `tools/mcp/imagen.swift serie`: una carpeta de imágenes numeradas (orden
  natural) o un video. Saca un rango (`desde`, `hasta`, `paso`), ajusta cada corte a un tamaño común múltiplo de 16
  (512 px de lado mayor por defecto), detecta si es gris, arma los bloques (≤ 1,2 MB), la figura fija (≤ 1600 px y
  250 KB), una hoja de contactos y lee con Vision el texto de cada corte para avisar de nombres o números de historia
  quemados. Simula por defecto; de verdad sube los bloques a la carpeta del tema en el Drive de quien está conectado y
  guarda la ficha en el estudio. Elegir un rango o saltear cuadros la marca `recortada`, que una licencia ND no admite.
- **Validación**: `tools/validar` y `app/validacion.js` comprueban la cuenta de bloques, el corte clave, `fps` del cine
  y, en el repositorio, que cada bloque exista y mida lo que dice la ficha. Publicar (estudio y MCP) no manda a la
  papelera los bloques de una serie en uso (`bloquesEnDrive()`).
- **Fuentes**: nunca el PACS (v1). Sirven series públicas con licencia que lo permita: TCIA (cada colección dice la
  suya), casos de Radiopaedia (CC BY-NC-SA 3.0) y videos de artículos CC BY. Exportar con la ventana ya puesta y sin
  anotaciones, y mirar la hoja de contactos antes de guardar.

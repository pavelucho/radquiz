# Guía de estilo para generar casos con IA

Esta guía es la referencia completa de cómo se escriben los casos. Sirve para cualquier segmento y con **cualquier
IA** (ChatGPT, Gemini, Copilot, Claude, DeepSeek…). El estudio web (`estudio.html`) arma solo el texto de
instrucciones a partir de estas reglas, así que un autor normal no necesita leer este documento: lo copia y lo pega
en la IA que use. El resultado pasa por el validador (`tools/validar`) antes de publicarse.

Publicar no exige revisión previa: el caso sale como «sin verificar» y un radiólogo le pone después el sello
«verificado». Cuanto mejor sigas estas reglas, antes lo consigue.

Formato exacto: `schema/paquete.schema.json`, `schema/caso.schema.json` y `schema/fuentes.schema.json`.

## 1. Reglas que no se negocian

1. **Solo la fuente cargada.** Todo lo que diga un caso (hallazgo, cifra, clasificación, secuencia, conducta) tiene que
   estar en la fuente. Si no está, no se escribe. No se agregan conocimientos «de cultura general», aunque sean ciertos.
2. **Nada de datos clínicos inventados.** Edad, sexo, síntomas o antecedentes van en el enunciado solo si la leyenda
   de *esa* figura —o, en un libro o banco de casos, la presentación clínica de *ese* caso— los dice. Que el artículo describa un síntoma en general no autoriza a atribuírselo a ese paciente.
3. **Cada caso lleva `evidencia`:** la ubicación (página, figura o tabla) y la frase textual de la fuente que sostiene
   la respuesta y la explicación. Si no se encuentra la frase, el caso no se escribe.
4. **Las leyendas se copian tal cual**, en el idioma de la fuente, en `leyenda_original`. Traducir una leyenda es
   adaptarla, y las licencias ND lo prohíben.
5. **Figuras con licencia ND (sin derivadas):** se permite comprimir y redimensionar. No se recortan paneles, no se
   separa una tabla en pedazos y no se dibujan flechas. La figura o tabla se usa entera; si da la respuesta, se muestra
   en la respuesta (`"mostrar_en": "respuesta"`).
6. **Sin HTML.** Los textos van en Markdown limitado: `**negrita**`, `*cursiva*`, listas con `- ` o `1. ` y párrafos.
   Los símbolos se escriben tal cual: `<`, `≥`, `%`.

## 2. Tipo de caso

- **`imagen`**: la respuesta depende de mirar la imagen. Es el tipo principal: la imagen es el caso.
- **`concepto`**: se responde sin mirar (protocolo, epidemiología, diferencial). Va sin imagen o con la imagen solo en la
  respuesta. Nunca se pone una imagen decorativa en la pregunta (por ejemplo, una RM para una pregunta sobre TC).
- No son de imagen aunque lleven figura: definiciones, cifras, frecuencias, criterios, «qué característica define…».
- Meta por paquete: al menos 70 % de casos tipo `imagen` y dos por figura (el comprobador del `.zip` lo exige).

## 3. Clasificación: segmento → área

Cada caso lleva `clasificacion`: una o más parejas `{ "segmento", "area" }`, y la primera es la principal. Los
segmentos son los 11 del repositorio; las áreas son una lista cerrada por segmento en `app/areas.js`, de donde las
toman el estudio, las instrucciones para la IA y `tools/validar`.

- Un caso puede estar en varios segmentos: una pareja por cada uno. Displasia del desarrollo de la cadera →
  `musculoesqueletico/cadera-pelvis` y `pediatria/musculoesqueletico`; biopsia hepática guiada por TC → `abdomen/higado` e
  `intervencionismo`; artefacto del ángulo mágico en una RM de rodilla → `musculoesqueletico/rodilla` y
  `fisica-tecnica`.
- `pediatria`, solo si la entidad es propia de la infancia (malformaciones del desarrollo, tumores pediátricos,
  maltrato, neonatología…); la edad sola no basta: un linfoma o un Chiari I en un adolescente no son pediatría
  (decisión del autor, 2026-10-07).
  `intervencionismo`, si la pregunta trata de un procedimiento guiado por imagen. `fisica-tecnica`, si trata de la
  técnica, la secuencia, un artefacto, la dosis o el contraste.
- Columna: médula, canal y raíces → `neurorradiologia/columna`; hueso, fracturas y articulaciones →
  `musculoesqueletico/columna`. Si toca las dos cosas, las dos parejas.
- Si ninguna área encaja, la pareja va a `miscelaneas` de ese segmento (la tienen todos los que tienen áreas): no se
  fuerza una que no corresponde. Si muchos casos terminan ahí, conviene un área nueva. Mama e intervencionismo
  todavía no tienen áreas y van sin `area`.
- Sin `clasificacion`, el caso es del segmento del paquete y no tiene área.
- Un área nueva es una línea en `app/areas.js`. Su id no se cambia ni se borra mientras algún caso lo use.

### Dificultad: cuatro niveles, por el contenido y la bibliografía

Cada caso lleva `dificultad`: `{ "nivel": 1–4, "motivo": "…", "por": "ia" | "autor" | "revisor" }`. El residente
no la ve; el tablero por equipos ordena con ella las filas (100 = nivel 1). Se decide por el **contenido** del caso
contrastado con la **bibliografía**, nunca por cuántos aciertan (decisión del 2026-10-01). El referente es el
currículo europeo de la ESR ([ETC](https://www.myesr.org/education/training-curricula/)): nivel I = primeros tres
años, nivel II = años 4 y 5, nivel III = subespecialidad después de la certificación. La residencia de HNERM/UNMSM
dura tres años.

| nivel | nombre | referente | típico |
|---|---|---|---|
| 1 | Básico | R1 · ETC I temprano | Anatomía normal, técnica, signo o diagnóstico clásico que se reconoce de vista, entidad común con presentación típica |
| 2 | Intermedio | R2 · ETC I | Diagnóstico típico que integra clínica e imagen, diferencial frecuente, complicación conocida de una entidad común |
| 3 | Avanzado | R3 y egreso · ETC II | Entidad poco frecuente, presentación atípica, diferencial fino, clasificación o estadificación que cambia el manejo, asociación sindrómica |
| 4 | Subespecialidad | Fellow · ETC III | Entidad rara, signo sutil o de nicho, clasificación detallada de la subespecialidad, dato de literatura especializada |

- Se miran cuatro cosas: la frecuencia de la entidad (lo que dice la fuente: «classic», «common» bajan; «rare»,
  «atypical», «pitfall», «subtle» suben), la tarea (reconocer → diagnosticar → diferenciar → clasificar y decidir),
  la sutileza del hallazgo y el nivel del currículo. Pesa más lo más exigente.
- `motivo` (20 a 200 caracteres en lo que escribe la IA; el esquema admite hasta 300) dice qué referente decidió.
- Un cuestionario bien hecho tiene casos de varios niveles: con más del 70 % en uno, el validador avisa.
- Sin `dificultad`, el caso cuenta como nivel 2. No es error: el validador solo avisa.
- Es un metadato, como `clasificacion`: cambiarla no quita el sello de verificado.
- Límite conocido: el juicio de expertos predice solo en parte la dificultad real (R = 0,57 en un examen de
  licenciatura médica, [BMC Med Educ 2024](https://bmcmededuc.biomedcentral.com/articles/10.1186/s12909-024-06012-x)).
  Por eso el presentador puede reordenar las casillas y un revisor corrige el nivel en el estudio.

### Opciones tapadas y `requiere_opciones`

Con las cinco opciones tapadas, el enunciado (y la figura) tiene que bastar para decir la respuesta: es la regla
«cover the options» del manual de redacción de preguntas del NBME, y la usa el modo **sin alternativas** de la
práctica y del tablero. «¿Cuál es el diagnóstico más probable?» sirve; «¿Cuál de las siguientes afirmaciones es
correcta?» no. Si la pregunta de verdad no se entiende sin la lista, el caso lleva `"requiere_opciones": true` y en
ese modo se muestra con sus opciones; en la duda, se reescribe el enunciado.

## 4. Enunciado

El formato de los bancos de casos tipo RadPrimer: la figura primero, un enunciado corto y una pregunta directa
(«¿Diagnóstico más probable?», «¿Qué señala la flecha?», «¿Qué signo se ve en el panel B?»). De RadPrimer se toma solo
el formato; el contenido sale de la fuente.

- **Dice dónde mirar, no qué hay.** Lleva, en este orden: la historia clínica (solo si la leyenda la da), la técnica
  —lado, plano, secuencia, condición (boca cerrada, apertura, poscontraste) y qué panel—, la marca que hay que mirar
  (flecha blanca, círculo, asterisco, número) sin decir qué señala, y una sola pregunta que termina en `?`. Si la
  leyenda no dice la secuencia, no se menciona. Menos de 250 caracteres: en la sala hay 45 s para leer, mirar y
  responder.
- **Lo que define la respuesta lo pone la imagen.** El enunciado no lleva la forma del hallazgo («fragmento»,
  «hendidura», «banda»), su trayecto o adónde se movió («migrado a la escotadura», «paralela al LCP»), el signo, el
  diagnóstico ni las palabras del título de la leyenda. Ejemplo: si la leyenda dice «sagital oblicuo medial a la
  cabeza condilar» y la respuesta es «desplazamiento discal medial», el enunciado dice solo «sagital oblicuo». Sin
  marca, dice dónde mirar («el cuerno posterior», «el foco hiperintenso de la faceta») sin decir qué es.
- **No cuenta lo que muestra la imagen.** Nada de «la RM muestra…», «se observa…», «la TC revela…», venga de la
  leyenda, de la sección de hallazgos de un caso («Findings») o del texto: esa descripción va en la primera viñeta de
  la explicación, «**Hallazgos:** …». «Se muestra la RM» o «RM coronal STIR (A)» sí valen. En un libro o banco de
  casos, la presentación clínica puede ir en el enunciado; los hallazgos, el diagnóstico y el diferencial, no. El
  comprobador del .zip lo bloquea.
- Una pregunta mira una sola cosa: un panel o una marca. Tres paneles con tres signos son tres preguntas, no una con
  «respectivamente».
- Varias preguntas de la misma figura se responden cada una sola y en cualquier orden (nada de «la misma figura»):
  ninguna da en su enunciado o sus opciones la respuesta de otra, y no hay dos con la misma respuesta.
- Nada de «todas las anteriores», «ninguna» ni preguntas en negativo («¿cuál NO…?»).
- **Prueba de la imagen tapada:** con la figura tapada, quien leyó el artículo no puede responder. Si puede, el
  enunciado describe el hallazgo (pasa a «Hallazgos» en la explicación), un antecedente da por sí solo el
  diagnóstico (sale del enunciado) o el caso es de concepto.
- `tema` va como «Grupo · Subtema». El grupo es la columna del tablero y se ve antes de responder: nombra el área
  («Roturas meniscales»), nunca la respuesta. El subtema solo se ve después.

## 5. Opciones

- **Cinco opciones**, una sola correcta, mutuamente excluyentes.
- **Distractores plausibles:** diagnósticos diferenciales reales de la misma región y modalidad, o errores típicos del
  residente. Nada absurdo ni gracioso.
- **Homogéneas en forma, contenido y largo.** La correcta no debe ser la más larga: es la pista más conocida para
  adivinar ([Haladyna 2002](https://doi.org/10.1207/S15324818AME1503_5)). Si la correcta necesita más palabras,
  alargue los distractores con detalles plausibles o acorte la correcta.
- Misma estructura gramatical en las cinco («Diagnóstico; riesgo», «X, Y y Z»).
- En los casos de imagen, cada opción nombra un hallazgo, una estructura, un signo o un diagnóstico, casi siempre en 1
  a 8 palabras.
- Una palabra del enunciado que solo está en la correcta es una pista, aunque cambie la terminación («migrado» y
  «migración»).
- **Prueba de las opciones solas:** leídas sin la imagen ni el enunciado, no se ve cuál es la correcta.
- La app baraja las opciones. Si el orden importa (por ejemplo, grados de una escala), poner `"barajar": false`.
- `correcta` cuenta desde 0: 0 = A, 1 = B, … 4 = E.

## 6. Explicación y perla

- **Explicación:** 2 a 4 viñetas. Primero por qué la correcta es correcta: en un caso de imagen, la viñeta empieza con
  «**Hallazgos:**» y dice lo que se ve, dónde y cómo se llama (es el lugar de la descripción que no va en el
  enunciado). Después el
  concepto clave de la fuente. Si la fuente lo permite, una viñeta que diferencie el distractor más tentador.
- Usa el vocabulario de la fuente y no afirma más que ella («contribuye» no se convierte en «inicia»; «puede sugerir»
  no se convierte en «es diagnóstico de»).
- **Perla**: la enseñanza clave del caso, en una frase práctica, también sacada de la fuente. El esquema la deja
  opcional, pero se escribe siempre: el tablero por equipos la proyecta como diapositiva «Clave para llevarse».
- Nunca se inventan citas, cifras ni referencias.

## 7. Ficha de cada imagen

Va una sola vez, en el catálogo `imagenes` del paquete, y los casos la citan por su id.

Antes de escribir se **mira cada figura**: qué es cada panel (imagen, esquema, foto de artroscopia o de patología,
tabla), qué marcas tiene y qué está escrito dentro. La figura sale entera en la pregunta —las ND no se recortan—, así
que un panel o un rótulo que da la respuesta («HANDLE FRAGMENT», «PCL», un esquema del hallazgo) la deja fuera de la
pregunta de ese caso: va en la respuesta, o el caso pregunta otra cosa.

- `leyenda_original`: textual.
- `paneles`: uno por letra (`"A"`, `"B"`…) o `"único"`. En cada uno: `plano`, `secuencia`, `condicion` y, si la
  leyenda lo dice, `lado`.
- **Clave ausente = pendiente.** **`null` = la fuente no lo indica.** Nunca se rellena con una suposición: lo que se
  ve pero la leyenda no dice va en `notas`, para que el revisor lo confirme. Una IA que no pudo ver la figura lo dice
  ahí: «No vi la figura: paneles y marcas según la leyenda».
- `marcas`: todas las que se ven, con su panel y lo que señala según la leyenda. Un enunciado que nombra una marca o
  un panel que la ficha no tiene es un error.
- `modificaciones`: lista de cambios hechos a la figura (`redimensionada`, `comprimida`…). Con licencias ND solo se
  admiten esos dos.
- `serie` (opcional): la figura es una **serie** que se recorre corte a corte (TC, RM) o un **cine** que se reproduce
  (ecografía, angiografía, fluoroscopía). No la escribe la IA: la arma `serie_armar` (servidor MCP) desde imágenes
  exportadas o un video, y la figura normal de la ficha es el corte clave. Para el texto cambia poco: el enunciado
  puede decir «recorra la serie axial» o «reproduzca el cine», y dice dónde mirar («en los cortes del techo
  ventricular»), nunca en qué corte está el hallazgo ni qué se ve. Con una serie no hace falta que el corte clave
  muestre lo que se pregunta: buscarlo es parte de la lectura.

## 8. Antiejemplos (errores reales del piloto ATM y de los temas de MSK y RadCases)

| Error | Cómo estaba | Cómo quedó |
| --- | --- | --- |
| Enunciado que describe el hallazgo | «…se evidencia una rotura que involucra un tercio del menisco, con un fragmento central migrado que simula la empuñadura de un cubo (flecha). ¿Qué tipo de rotura representa?» (meniscos) | «Rodilla, sagital DP (panel d). ¿Qué signo señalan las flechas?», con un panel sin rótulos |
| Enunciado con los hallazgos del libro | «Una triatleta sufre una caída de bicicleta. La RM coronal de pelvis sensible a líquido muestra un espacio lleno de líquido en lugar del tendón proximal de los isquiotibiales… ¿Cuál es el diagnóstico?» (RadCases MSK, y unos 670 de 852 casos de los siete RadCases) | «Una triatleta sufre una caída de bicicleta. RM coronal de pelvis, secuencia sensible a líquido. ¿Cuál es el diagnóstico?», y la descripción en «**Hallazgos:**» de la explicación |
| Figura con la respuesta escrita, en la pregunta | Fig. 17 de meniscos —«HANDLE FRAGMENT» en el panel c— en la pregunta de «¿Qué tipo de rotura?» | Esa figura, solo en la respuesta |
| Una pregunta para tres paneles | «¿Cuáles son los tres signos señalados en a, b y c, respectivamente?», con «rotura radial» en el enunciado | Tres preguntas, una por panel: «Sagital DP (panel b). ¿Qué signo señala la punta de flecha?» |
| Datos clínicos inventados | «Mujer de 34 años con chasquido y dolor en ATM derecha…» (la leyenda de la Fig. 2 no trae edad, sexo ni síntomas) | «ATM derecha. Cortes sagitales oblicuos en máxima intercuspidación, lateral (A) y medial (B). ¿Qué muestra la flecha blanca?» |
| Pista en el enunciado | «…sagital oblicuo medial a la cabeza condilar. ¿Qué muestra la flecha?» → desplazamiento medial | «Corte coronal (A) y sagital oblicuo (B). ¿Qué muestra la flecha blanca?» |
| Correcta mucho más larga | Correcta de 160 caracteres; la siguiente, de 69 | Cinco opciones de 50 a 66 caracteres |
| Afirmar más que la fuente | «El pterigoideo lateral **inicia** la apertura» | «**contribuye** a la apertura», como dice la fuente |
| Imagen decorativa | RM de artrosis para preguntar cuándo se indica TC | Caso tipo `concepto`, sin imagen |
| Figura ND modificada | Tabla 1 recortada en dos imágenes | Tabla 1 entera, mostrada en la respuesta |
| HTML en los textos | `<b>1</b>`, `&lt;5%` | `**1**`, `< 5 %` |

## 9. Casos modelo

### Caso de imagen

Enunciado con la descripción técnica de la leyenda, sin delatar el diagnóstico; distractores del mismo grupo; la
evidencia es la leyenda y la frase del texto que define «parcial».

```json
{
  "id": "atm-10",
  "tema": "Desplazamiento discal · Parcial",
  "clasificacion": [{ "segmento": "cabeza-cuello", "area": "atm" }],
  "etiquetas": ["ATM", "RM", "desplazamiento discal"],
  "tipo": "imagen",
  "enunciado": "ATM izquierda. Cortes sagitales oblicuos en máxima intercuspidación, lateral (A) y medial (B). ¿Diagnóstico?",
  "imagenes": [{ "ref": "fig03", "mostrar_en": "pregunta" }],
  "opciones": [
    "Desplazamiento discal medial",
    "Desplazamiento discal anterior completo",
    "Desplazamiento discal posterior",
    "Desplazamiento discal anterior parcial",
    "ATM normal"
  ],
  "correcta": 3,
  "explicacion": "- **Hallazgos:** en el corte lateral (A) el disco está por delante del cóndilo; en el medial (B) está en posición normal.\n- Si solo un segmento del disco está por delante del cóndilo, el desplazamiento es **parcial**.\n- Se reconoce comparando los cortes laterales con los mediales.",
  "evidencia": [
    {
      "fuente": "lopezramirez2024",
      "ubicacion": "p. 140, leyenda de la Figura 3",
      "cita": "Desplazamiento discal anterior parcial. Cortes sagitales oblicuos en máxima intercuspidación en la articulación temporomandibular izquierda que demuestran desplazamiento discal anterior en cortes laterales (A), con normal posición en cortes mediales (B) (flecha blanca)."
    },
    {
      "fuente": "lopezramirez2024",
      "ubicacion": "p. 145",
      "cita": "en el desplazamiento anterior completo todo el disco se encuentra delante del cóndilo mandibular, en los desplazamientos parciales solo un segmento es anterior al cóndilo"
    }
  ],
  "estado": "borrador",
  "autor": "pluna",
  "revisor": null
}
```

Y su ficha en el catálogo del paquete:

```json
"fig03": {
  "archivo": "fig03.jpg",
  "fuente": "lopezramirez2024",
  "figura": "Figura 3",
  "leyenda_original": "Desplazamiento discal anterior parcial. Cortes sagitales oblicuos en máxima intercuspidación en la articulación temporomandibular izquierda que demuestran desplazamiento discal anterior en cortes laterales (A), con normal posición en cortes mediales (B) (flecha blanca).",
  "modalidad": "RM",
  "paneles": [
    { "id": "A", "lado": "izquierdo", "plano": "sagital oblicuo, corte lateral", "secuencia": null, "condicion": "máxima intercuspidación" },
    { "id": "B", "lado": "izquierdo", "plano": "sagital oblicuo, corte medial", "secuencia": null, "condicion": "máxima intercuspidación" }
  ],
  "marcas": [
    { "marca": "flecha blanca", "panel": "A y B", "senala": "disco: desplazado hacia anterior en A, en posición normal en B" }
  ],
  "modificaciones": []
}
```

### Caso de concepto

Sin imagen; opciones de largo parecido y con la misma forma; cada cifra de la explicación tiene su frase en la evidencia.

```json
{
  "id": "atm-15",
  "tema": "Desplazamiento discal · Relevancia clínica",
  "clasificacion": [{ "segmento": "cabeza-cuello", "area": "atm" }],
  "etiquetas": ["ATM", "RM", "desplazamiento discal", "epidemiología"],
  "tipo": "concepto",
  "enunciado": "Una RM de ATM muestra un desplazamiento discal anterior. Según la revisión, ¿qué afirmación es correcta?",
  "imagenes": [],
  "opciones": [
    "Se evalúa mejor con TC que con resonancia magnética",
    "Es raro: menos del 5 % de los pacientes con TTM tiene lesión discal",
    "Solo tiene relevancia si coexiste con artrosis de la ATM",
    "Siempre es patológico y explica los síntomas del paciente",
    "Puede verse en asintomáticos; hay que buscar otros signos de TTM"
  ],
  "correcta": 4,
  "explicacion": "- Las lesiones del disco son la causa más frecuente de TTM y el hallazgo más común en RM: hasta un **70 %** de los pacientes.\n- Sin embargo, hasta un **34 % de la población asintomática** tiene un disco desplazado.\n- Por eso hay que buscar otros signos de TTM: **derrame articular, rotura de las capas retrodiscales o aumento del grosor de la inserción del pterigoideo lateral**.\n- Los TTM afectan al 5-12 % de la población, con mayor prevalencia en mujeres.",
  "evidencia": [
    { "fuente": "lopezramirez2024", "ubicacion": "p. 143", "cita": "se ha reportado que hasta un 34% de la población asintomática poseen como hallazgo imagenológico un desplazamiento del disco articular." },
    { "fuente": "lopezramirez2024", "ubicacion": "p. 143", "cita": "se debe prestar especial atención a otros signos que pueden sugerir TTM, tales como derrame articular, rotura de capas retrodiscales o aumento del grosor de la inserción del musculo pterigoideo lateral." },
    { "fuente": "lopezramirez2024", "ubicacion": "p. 143", "cita": "Las lesiones del disco articular son la causa más frecuente de los TTM, siendo el hallazgo más común en la RM, encontrándose en hasta un 70% de los pacientes." },
    { "fuente": "lopezramirez2024", "ubicacion": "p. 143", "cita": "Se estima que afectan entre un 5-12% de la población, con una prevalencia mayor en mujeres." }
  ],
  "estado": "borrador",
  "autor": "pluna",
  "revisor": null
}
```

## 9 bis. Lecturas (casos abiertos, sin alternativas)

Una lectura (`lecturas` en `paquete.json`, `schema/lectura.schema.json`) es un caso entero al estilo de los libros de
casos. Lo que cambia respecto de un caso de opción múltiple:

- **Todo lo de la página 1 se ve a la vez**: el encabezado clínico (`presentacion`, una línea) y todas las preguntas.
  Ninguno puede decir el diagnóstico (`tema`) ni una respuesta aceptada del diagnóstico, ni la respuesta de otra
  pregunta: el validador lo busca palabra por palabra. Si la fuente nombra la entidad en una pregunta, se escribe
  «esta entidad», «esta lesión».
- **Preguntas en el orden del razonamiento**: hallazgos → diagnóstico o diferencial → lo demás (técnica, clasificación,
  mecanismo, asociaciones, epidemiología, manejo). Si la fuente no pregunta el diagnóstico, se agrega «¿Cuál es el
  diagnóstico más probable?».
- **`puntos_clave`** en la de hallazgos: una idea corta por hallazgo, para que quien lee marque cuáles dijo.
- **`aceptadas`** en la de diagnóstico (y en cualquier otra de respuesta corta): las formas que valen, en español,
  inglés, epónimo o sigla.
- **Figuras**: las limpias en la página 1 (`mostrar_en: "pregunta"`) y las anotadas en la 2, cada una con su `leyenda`
  en español y con palabras propias (qué muestra y qué señala cada marca). La `leyenda_original` de la ficha va tal cual.
- **Respuestas fieles a la fuente**, sin datos que no da; `explicacion` para la discusión y `perlas` (hasta 8).

## 10. Cómo pedírselo a la IA

> Con la guía de estilo de RadQuiz cargada y el PDF adjunto, arma el paquete `temas/<segmento>/<id>/`:
> `fuentes.json` con licencia verificada en el PDF (cita la frase de la licencia), catálogo de imágenes con la leyenda
> textual de cada figura, y entre 15 y 30 casos en estado borrador. Cada caso con su evidencia textual y su clasificación.
> Si una figura tiene licencia ND, no la recortes. Al terminar corre `tools/validar` y corrige todo lo que marque.

## 11. Antes de entregar

- [ ] `tools/validar` sin errores; los avisos, leídos uno por uno.
- [ ] Ningún dato clínico que no esté en la leyenda.
- [ ] Cada caso con su `clasificacion`; `pediatria` solo si la fuente da la edad o la entidad es de la infancia.
- [ ] Cada caso con su `dificultad` (nivel y motivo), y niveles repartidos.
- [ ] Con las opciones tapadas, cada enunciado se contesta; si no, `requiere_opciones: true`.
- [ ] Ningún enunciado que contenga la palabra clave de la respuesta.
- [ ] Con la imagen tapada, ningún caso de imagen se responde.
- [ ] Ningún enunciado de imagen cuenta lo que muestra la figura («muestra», «se observa», «revela»): eso va en
  «**Hallazgos:**», la primera viñeta de la explicación.
- [ ] Ninguna figura que sale en una pregunta tiene un panel o un rótulo con la respuesta de ese caso.
- [ ] Al menos el 70 % de los casos son de imagen.
- [ ] La correcta no es la opción más larga en más de un tercio de los casos (el validador lo cuenta).
- [ ] Cada afirmación de la explicación tiene su frase en `evidencia`.
- [ ] Cada caso tiene su perla, sacada de la fuente.
- [ ] Leyendas textuales; campos que la fuente no dice, en `null`; lo que no se pudo confirmar, en `notas`.

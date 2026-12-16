// RadQuiz — reglas del formato para el estudio web. Son las mismas de tools/validar, con mensajes para no expertos.
// El validador de Python vuelve a revisar todo antes de publicar: este módulo es la ayuda inmediata.
import { CON_COPYRIGHT, SEGMENTOS, NIVELES } from "./comun.js";
import { AREAS } from "./areas.js";

// «nd»: solo se puede redimensionar y comprimir. «Con copyright» es la fuente sin licencia abierta: sus figuras
// las aloja y responde por ellas quien publica, y la web no muestra ninguna licencia.
export const LICENCIAS = [
  { valor: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/", nd: false },
  { valor: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/", nd: false },
  { valor: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/", nd: false },
  { valor: "CC BY-NC-SA 4.0", url: "https://creativecommons.org/licenses/by-nc-sa/4.0/", nd: false },
  { valor: "CC BY-NC-ND 4.0", url: "https://creativecommons.org/licenses/by-nc-nd/4.0/", nd: true },
  { valor: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/", nd: false },
  { valor: "CC BY-NC-SA 3.0", url: "https://creativecommons.org/licenses/by-nc-sa/3.0/", nd: false },
  { valor: "CC BY-NC-ND 3.0", url: "https://creativecommons.org/licenses/by-nc-nd/3.0/", nd: true },
  { valor: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/", nd: false },
  { valor: "Dominio público", url: "", nd: false },
  { valor: CON_COPYRIGHT, url: "", nd: true, etiqueta: "Con copyright (sin licencia abierta)" },
];
// Los cuatro tipos del esquema. El DOI no es obligatorio en ninguno: muchas fuentes buenas no lo tienen (páginas
// como The Radiology Assistant, casos de Radiopaedia, artículos viejos de SciELO). Si se escribe, tiene que ser
// válido; un artículo sin DOI solo da aviso, para que se busque antes de darlo por inexistente.
export const TIPOS_FUENTE = [
  { valor: "articulo", etiqueta: "Artículo de revista" },
  { valor: "banco", etiqueta: "Página web o sitio educativo (Radiology Assistant…)" },
  { valor: "caso", etiqueta: "Caso de un banco público (Radiopaedia…)" },
  { valor: "libro", etiqueta: "Libro o capítulo" },
];
const DOI = /^10\.\d{4,9}\/\S+$/;
export const MODALIDADES = ["Rx", "US", "TC", "RM", "MN", "PET-TC", "Mamografía", "Fluoroscopía", "Angiografía"];
export const LADOS = ["derecho", "izquierdo", "bilateral"];
const BLOQUEADOS = ["statdx.com", "radprimer.com", "imaios.com", "e-anatomy.org"];
// La frase copiada de la fuente tiene que decir la licencia CC que se eligió. Las mismas tres pruebas están en
// tools/validar. Salieron de temas reales: IA que «asumieron» una licencia CC para pasar el validador.
const MENCIONA_CC = /creative\s*commons|creativecommons\.org|\bCC[\s-]?(BY|0)\b/i;
const SUPUESTO = /asumid|provisional|para (la )?validaci|no se documenta|seg[uú]n (las )?instrucciones/i;
const RESERVADOS = /personal (non-commercial )?use|uso personal|all rights reserved|todos los derechos reservados/i;
const HTML = /<\/?[a-zA-Z][^>]*>|&[a-zA-Z]+;|&#[0-9]+;/;
const LETRAS = "ABCDE";

export const lista = (x) => (Array.isArray(x) ? x : x && typeof x === "object" ? Object.values(x) : []);

export function slug(texto) {
  return String(texto || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

// «Figura 2» → fig02 · «Tabla 1» → tabla1 · «Fig. 3B» → fig03b
export function idImagen(figura) {
  const t = slug(figura);
  const m = t.match(/^(fig|figura|figure|imagen|tabla|table|cuadro)-?(\d+)-?([a-z])?$/);
  if (!m) return t || "imagen";
  const base = /tab|cuadro/.test(m[1]) ? "tabla" : "fig";
  const numero = base === "fig" ? m[2].padStart(2, "0") : m[2];
  return `${base}${numero}${m[3] || ""}`;
}

export function normalizarFigura(texto) {
  return idImagen(texto);
}

// ---------- clasificación: cada caso lleva una o más parejas segmento → área, de la lista de areas.js.
// La primera es la principal. Sin «clasificacion», el caso es del segmento del tema y no tiene área.

// Lo que escribe una IA se parece a los ids pero no siempre es igual: «Musculoesquelético», «MSK»,
// «Muñeca y mano». Se compara sin tildes, sin mayúsculas y sin la «y».
const comparable = (texto) => slug(texto).replace(/-y-/g, "-");
const ALIAS_SEGMENTO = {
  msk: "musculoesqueletico", "musculo-esqueletico": "musculoesqueletico", osteomuscular: "musculoesqueletico",
  neuro: "neurorradiologia", "neuro-radiologia": "neurorradiologia", orl: "cabeza-cuello",
  cardio: "cardiovascular", gu: "genitourinario", urogenital: "genitourinario",
  pediatrica: "pediatria", pediatrico: "pediatria", intervencionista: "intervencionismo",
  fisica: "fisica-tecnica", tecnica: "fisica-tecnica",
};

export function idSegmento(texto) {
  const k = comparable(texto);
  if (!k) return "";
  return ALIAS_SEGMENTO[k] || Object.keys(SEGMENTOS).find((s) => comparable(s) === k || comparable(SEGMENTOS[s]) === k) || "";
}

function idArea(segmento, texto) {
  const k = comparable(texto);
  const areas = AREAS[segmento] || {};
  return (k && Object.keys(areas).find((a) => comparable(a) === k || comparable(areas[a]) === k)) || "";
}

// Deja la clasificación como la pide el formato, venga de donde venga (una IA, un .zip, el editor):
// [{ segmento, area? }], sin repetidos. Lo que no reconoce se anota en «desconocidas» y no entra: un segmento
// inventado se descarta; un área inventada deja la pareja sin área, y eso el validador lo avisa.
export function normalizarClasificacion(valor, desconocidas = []) {
  const pares = [];
  for (const bruto of lista(valor)) {
    const [s, a] = typeof bruto === "string" ? bruto.split(/\s*[/→>·:]\s*/) : [bruto?.segmento, bruto?.area];
    const segmento = idSegmento(s);
    if (!segmento) {
      if (s) desconocidas.push(String(s));
      continue;
    }
    const area = idArea(segmento, a);
    if (a && !area) desconocidas.push(`${segmento}/${a}`);
    pares.push(area ? { segmento, area } : { segmento });
  }
  // Fuera los repetidos, y la pareja sin área de un segmento que ya tiene una con área.
  return pares.filter((p, i) => pares.findIndex((q) => q.segmento === p.segmento && q.area === p.area) === i
    && (p.area || !pares.some((q) => q.segmento === p.segmento && q.area)));
}

// La clasificación con la que cuenta el caso: la suya o, si no tiene, el segmento del tema sin área.
export function clasificacionDe(caso, segmentoTema = "") {
  const propia = lista(caso?.clasificacion).filter((p) => p && p.segmento)
    .map((p) => (p.area ? { segmento: p.segmento, area: p.area } : { segmento: p.segmento }));
  if (propia.length) return propia;
  return segmentoTema ? [{ segmento: segmentoTema }] : [];
}

export function nombreClasificacion({ segmento, area }) {
  const nombre = SEGMENTOS[segmento] || segmento;
  return area ? `${nombre} · ${(AREAS[segmento] || {})[area] || area}` : nombre;
}

function validarClasificacion(caso, segmentoTema) {
  const p = [];
  const vistas = new Set();
  for (const par of clasificacionDe(caso, segmentoTema)) {
    const nombre = SEGMENTOS[par.segmento];
    if (!nombre) {
      p.push(problema("error", `El segmento «${par.segmento}» no existe.`));
      continue;
    }
    const areas = AREAS[par.segmento] || {};
    const clave = `${par.segmento}/${par.area || ""}`;
    if (vistas.has(clave)) p.push(problema("error", `«${nombreClasificacion(par)}» está repetido en la clasificación.`));
    vistas.add(clave);
    if (par.area && !areas[par.area]) p.push(problema("error", `«${par.area}» no es un área de ${nombre}: elige una de la lista.`));
    else if (!par.area && Object.keys(areas).length) p.push(problema("aviso", `Falta el área dentro de ${nombre}.`));
  }
  return p;
}

// ---------- dificultad y modo sin alternativas.

export const ORIGENES_DIFICULTAD = ["ia", "autor", "revisor"];
const NOMBRE_NIVEL = Object.fromEntries(Object.entries(NIVELES).map(([n, v]) => [slug(v.nombre), Number(n)]));

// Deja la dificultad como la pide el formato, venga de una IA, de un .zip o del editor: { nivel, motivo?, por? },
// o null si no hay un nivel reconocible. Acepta 3, "3", "Avanzado" o { nivel: 3, motivo: "…" }.
export function normalizarDificultad(valor, porDefecto = "") {
  const bruto = valor && typeof valor === "object" ? valor : { nivel: valor };
  const texto = String(bruto.nivel ?? "").trim();
  const nivel = /^[1-4]$/.test(texto) ? Number(texto) : NOMBRE_NIVEL[slug(texto)];
  if (!nivel) return null;
  const motivo = String(bruto.motivo ?? "").trim().slice(0, 300);
  const por = ORIGENES_DIFICULTAD.includes(bruto.por) ? bruto.por : porDefecto;
  return { nivel, ...(motivo ? { motivo } : {}), ...(por ? { por } : {}) };
}

// Enunciados que, por su forma, suelen necesitar las opciones a la vista: «¿cuál de las siguientes NO…?»,
// «excepto», verdadero/falso. Es solo una pista para el autor: «¿Cuál de los siguientes es el diagnóstico más
// probable?» también coincide y se contesta sin opciones (la regla de tapar las opciones decide).
export function pareceRequerirOpciones(enunciado) {
  return /de (las|los) siguientes|cu[aá]l(es)? de (est[ao]s|ell[ao]s)|\bexcepto\b|\bNO\b|incorrect[ao]|\bfals[ao]\b|verdader|todas las anteriores|ninguna de las anteriores|menos (probable|frecuente)/
    .test(String(enunciado || ""));
}

function validarDificultad(caso) {
  if (caso.dificultad === undefined || caso.dificultad === null || caso.dificultad === "") return [];
  const d = caso.dificultad;
  if (typeof d !== "object" || !Number.isInteger(d.nivel) || !NIVELES[d.nivel]) {
    return [problema("error", "La dificultad tiene que ser un nivel del 1 al 4.")];
  }
  if (d.motivo && String(d.motivo).length > 300) return [problema("error", "El motivo de la dificultad pasa de 300 caracteres.")];
  return [];
}

function problema(tipo, texto) {
  return { tipo, texto };
}

export function validarFuente(f) {
  const p = [];
  if (!f) return [problema("error", "Falta completar la fuente.")];
  if (!f.cita || f.cita.length < 20) p.push(problema("error", "Falta la cita completa del artículo o caso."));
  if (f.doi && !DOI.test(f.doi)) p.push(problema("error", "El DOI no es válido: empieza con 10. (por ejemplo, 10.24875/AJI.23000069)."));
  if (!f.doi && (f.tipo || "articulo") === "articulo") {
    p.push(problema("aviso", "Artículo sin DOI: búscalo en doi.org o Crossref antes de dejarlo vacío. Sin DOI, la web enlaza a la dirección de la fuente."));
  }
  if (!/^https:\/\/\S+$/.test(f.url || "")) p.push(problema("error", "Falta el enlace (https://…) a la fuente."));
  const host = (() => { try { return new URL(f.url).hostname; } catch { return ""; } })();
  if (BLOQUEADOS.some((d) => host === d || host.endsWith("." + d))) p.push(problema("error", `No se puede usar ${host}: su contenido tiene copyright.`));
  if (!LICENCIAS.some((l) => l.valor === f.licencia)) p.push(problema("error", "Elige la licencia de la fuente."));
  if (!f.titular) p.push(problema("error", "Falta el titular de los derechos (lo que dice «©» en la fuente)."));
  const donde = f.verificacion?.donde || "";
  if (donde.length < 3) {
    p.push(problema("error", "Copia la frase de la fuente donde dice la licencia (así se comprueba que la leíste)."));
  } else if (/^CC/.test(f.licencia || "")) {
    if (!MENCIONA_CC.test(donde) || SUPUESTO.test(donde)) {
      p.push(problema("error", `La frase que copiaste no dice que la fuente tenga licencia ${f.licencia}. Si el documento no la dice con todas sus letras, elige «${CON_COPYRIGHT}».`));
    } else if (RESERVADOS.test(donde)) {
      p.push(problema("aviso", "La frase habla de derechos reservados o de uso personal: comprueba que la licencia abierta sea de verdad de este documento."));
    }
  }
  if (!f.credito) p.push(problema("aviso", "Falta el crédito corto que se muestra bajo cada imagen."));
  if (f.licencia === CON_COPYRIGHT) {
    p.push(problema("aviso", "Sin licencia abierta: bajo cada figura se verá «© titular · alojada por» quien publique, "
      + "sin enlace a ninguna licencia. Mostrarlas es responsabilidad de quien publica."));
  }
  return p;
}

export function validarImagen(img, fuente) {
  const p = [];
  if (!img.figura) p.push(problema("error", "Falta cómo se llama la figura en la fuente (por ejemplo, «Figura 2»)."));
  if (!img.leyenda_original) p.push(problema("error", "Falta la leyenda original de la figura."));
  const malos = lista(img.paneles).filter((p) => p.lado && !LADOS.includes(p.lado));
  if (malos.length) {
    p.push(problema("error", `El lado de un panel solo puede ser ${LADOS.join(", ")} o quedar vacío`
      + ` (panel ${malos.map((x) => x.id || "?").join(", ")}: «${malos[0].lado}»).`));
  }
  const licencia = LICENCIAS.find((l) => l.valor === fuente?.licencia);
  const prohibidas = lista(img.modificaciones).filter((m) => !["redimensionada", "comprimida"].includes(m));
  if (licencia?.nd && prohibidas.length) p.push(problema("error", "La licencia no permite recortar ni marcar esta figura."));
  if (img.serie) p.push(...validarSerie(img.serie));
  return p;
}

// Una serie (corte a corte o cine), como validar_serie() de tools/validar: que las cuentas cuadren. Los bloques
// los arma el ayudante del MCP (serie_armar); aquí no se miden sus píxeles.
export function validarSerie(serie) {
  const p = [];
  const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  if (!["cortes", "cine"].includes(serie.tipo)) p.push(problema("error", "La serie tiene que ser «cortes» o «cine»."));
  if (!entero(serie.cortes, 2, 400)) p.push(problema("error", "La serie tiene que tener de 2 a 400 cortes."));
  if (!entero(serie.por_bloque, 1, 36) || !entero(serie.columnas, 1, serie.por_bloque || 36)) {
    p.push(problema("error", "Cortes por bloque (1 a 36) o columnas (no más que los cortes por bloque) inválidos."));
  }
  const lado = lista(serie.lado);
  if (lado.length !== 2 || !lado.every((v) => entero(v, 32, 1024))) {
    p.push(problema("error", "El tamaño de los cortes tiene que ser ancho y alto, de 32 a 1024 px."));
  }
  if (!entero(serie.clave, 1, serie.cortes || 1)) p.push(problema("error", `El corte clave (${serie.clave}) está fuera de la serie.`));
  if (serie.tipo === "cine" && !(serie.fps >= 1 && serie.fps <= 60)) p.push(problema("error", "Un cine necesita de 1 a 60 cuadros por segundo."));
  const esperados = Math.ceil((serie.cortes || 0) / (serie.por_bloque || 1));
  const drive = lista(serie.bloques_drive);
  if (drive.length !== esperados) {
    p.push(problema("error", `La serie necesita ${esperados} bloques en el Drive y tiene ${drive.length}: vuelve a armarla.`));
  }
  return p;
}

export function validarCaso(caso, imagenes, segmentoTema = "") {
  const p = [];
  const opciones = lista(caso.opciones);
  const refs = lista(caso.imagenes);
  if (!caso.tema) p.push(problema("error", "Falta el subtema (por ejemplo, «Desplazamiento discal»)."));
  if (!caso.enunciado) p.push(problema("error", "Falta la pregunta."));
  else if (!caso.enunciado.trim().endsWith("?")) p.push(problema("aviso", "La pregunta debería terminar con «?»."));
  if (opciones.length < 4 || opciones.length > 5) p.push(problema("error", `Tiene ${opciones.length} opciones; deben ser 5.`));
  else if (opciones.length === 4) p.push(problema("aviso", "Tiene 4 opciones; la guía pide 5."));
  if (opciones.some((o) => !String(o || "").trim())) p.push(problema("error", "Hay una opción vacía."));
  const normal = opciones.map((o) => String(o).trim().toLowerCase());
  if (new Set(normal).size !== normal.length) p.push(problema("error", "Hay opciones repetidas."));
  if (!Number.isInteger(caso.correcta) || caso.correcta < 0 || caso.correcta >= opciones.length) p.push(problema("error", "Marca cuál es la opción correcta."));
  if (!caso.explicacion) p.push(problema("error", "Falta la explicación."));
  const evidencia = lista(caso.evidencia);
  if (!evidencia.length || evidencia.some((e) => !e.cita || e.cita.length < 10 || !e.ubicacion)) {
    p.push(problema("error", "Falta la evidencia: la página y la frase textual de la fuente que respalda la respuesta."));
  }
  for (const r of refs) {
    if (!imagenes[r.ref]) p.push(problema("error", `Usa una imagen que no está subida (${r.figura || r.ref}).`));
  }
  const enPregunta = refs.filter((r) => r.mostrar_en === "pregunta");
  if (caso.tipo === "imagen" && !enPregunta.length) p.push(problema("error", "Es un caso de imagen pero no muestra ninguna imagen en la pregunta."));
  if (caso.tipo === "concepto" && enPregunta.length) p.push(problema("aviso", "Es un caso de concepto con imagen en la pregunta: ¿la imagen hace falta?"));
  for (const [campo, texto] of [["pregunta", caso.enunciado], ["explicación", caso.explicacion], ["perla", caso.perla], ...opciones.map((o, i) => [`opción ${LETRAS[i]}`, o])]) {
    if (texto && HTML.test(texto)) p.push(problema("error", `La ${campo} tiene código HTML; usa texto normal.`));
  }
  if (Number.isInteger(caso.correcta) && opciones.length > 1 && caso.correcta < opciones.length) {
    const largos = opciones.map((o) => String(o).length);
    const otras = Math.max(...largos.filter((_, i) => i !== caso.correcta));
    if (largos[caso.correcta] >= 1.3 * otras) {
      p.push(problema("aviso", "La correcta es mucho más larga que las demás: se adivina por el largo. Iguala los largos."));
    }
  }
  p.push(...validarClasificacion(caso, segmentoTema));
  p.push(...validarDificultad(caso));
  return p;
}

// ---------- lecturas: casos abiertos al estilo de los libros de casos (app/lectura.js). Mismas reglas que
// validar_lectura() de tools/validar.

export const TIPOS_PREGUNTA = {
  hallazgos: "Hallazgos",
  diagnostico: "Diagnóstico",
  diferencial: "Diferencial",
  tecnica: "Técnica o siguiente estudio",
  clasificacion: "Clasificación o signo",
  mecanismo: "Mecanismo o causa",
  asociaciones: "Asociaciones y complicaciones",
  epidemiologia: "Epidemiología y cifras",
  manejo: "Manejo y pronóstico",
  otra: "Otra",
};

// Sin tildes, sin mayúsculas y con los signos como espacios, rodeado de espacios: así «Maisonneuve» se busca como
// palabra entera y no dentro de otra.
export function comparableLibre(texto) {
  return ` ${String(texto ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;
}

// Lo que no puede aparecer en la página 1: el tema y las respuestas aceptadas del diagnóstico.
// Sin repetidas: «Fractura de Maisonneuve» y «fractura de Maisonneuve» son la misma.
export function delatoras(lectura) {
  const salida = [lectura.tema];
  for (const p of lista(lectura.preguntas)) if (p?.tipo === "diagnostico") salida.push(...lista(p.aceptadas));
  const vistas = new Set();
  return salida.filter((r) => {
    const clave = comparableLibre(r);
    if (clave.trim().length < 5 || vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
}

export function validarLectura(lectura, imagenes, segmentoTema = "") {
  const p = [];
  const preguntas = lista(lectura.preguntas);
  const refs = lista(lectura.imagenes);
  if (!lectura.tema) p.push(problema("error", "Falta el diagnóstico o tema del caso (se ve solo al pasar la página)."));
  if (!lectura.presentacion) p.push(problema("error", "Falta el encabezado clínico de una línea."));
  if (!preguntas.length) p.push(problema("error", "Falta al menos una pregunta."));
  if (preguntas.length > 8) p.push(problema("error", `Tiene ${preguntas.length} preguntas; caben 8 como mucho.`));
  preguntas.forEach((q, i) => {
    const n = i + 1;
    if (!TIPOS_PREGUNTA[q.tipo]) p.push(problema("error", `La pregunta ${n} no tiene un tipo válido.`));
    if (!String(q.pregunta || "").trim()) p.push(problema("error", `La pregunta ${n} está vacía.`));
    else if (!String(q.pregunta).trim().endsWith("?")) p.push(problema("aviso", `La pregunta ${n} debería terminar con «?».`));
    if (!String(q.respuesta || "").trim()) p.push(problema("error", `Falta la respuesta de la pregunta ${n}.`));
    if (q.tipo === "hallazgos" && !lista(q.puntos_clave).length) {
      p.push(problema("error", `La pregunta ${n} es de hallazgos: faltan los puntos clave para marcar lo que se vio.`));
    }
    if (q.tipo === "diagnostico" && !lista(q.aceptadas).length) {
      p.push(problema("error", `La pregunta ${n} es de diagnóstico: faltan las respuestas aceptadas.`));
    }
  });
  if (preguntas.length && !preguntas.some((q) => q.tipo === "diagnostico" || q.tipo === "diferencial")) {
    p.push(problema("aviso", "Ninguna pregunta pide el diagnóstico ni el diferencial."));
  }
  // La página 1 enseña a la vez el encabezado y todas las preguntas: ninguna puede decir el diagnóstico.
  const pagina1 = [["El encabezado", lectura.presentacion], ...preguntas.map((q, i) => [`La pregunta ${i + 1}`, q.pregunta])];
  for (const respuesta of delatoras(lectura)) {
    const clave = comparableLibre(respuesta);
    for (const [donde, texto] of pagina1) {
      if (comparableLibre(texto).includes(clave)) {
        p.push(problema("error", `${donde} dice «${respuesta}», que es la respuesta: se ve antes de pasar la página.`));
      }
    }
  }
  for (const r of refs) {
    if (!imagenes[r.ref]) p.push(problema("error", `Usa una imagen que no está subida (${r.ref}).`));
  }
  if (!refs.some((r) => r.mostrar_en === "pregunta")) p.push(problema("error", "No tiene ninguna figura en la página 1: la lectura parte de la imagen."));
  const anotadas = refs.filter((r) => r.mostrar_en === "respuesta");
  if (!anotadas.length) p.push(problema("aviso", "Sin figuras anotadas: al pasar la página se verán otra vez las limpias."));
  const sinLeyenda = anotadas.filter((r) => !String(r.leyenda || "").trim());
  if (sinLeyenda.length) p.push(problema("aviso", `Falta la leyenda en español de ${sinLeyenda.map((r) => r.ref).join(", ")}.`));
  const evidencia = lista(lectura.evidencia);
  if (!evidencia.length || evidencia.some((e) => !e.cita || e.cita.length < 10 || !e.ubicacion)) {
    p.push(problema("error", "Falta la evidencia: la página y la frase textual de la fuente que respalda las respuestas."));
  }
  const textos = [["encabezado", lectura.presentacion], ["discusión", lectura.explicacion],
    ...lista(lectura.perlas).map((x) => ["perla", x]),
    ...preguntas.flatMap((q, i) => [[`pregunta ${i + 1}`, q.pregunta], [`respuesta ${i + 1}`, q.respuesta], ...lista(q.puntos_clave).map((x) => [`punto clave ${i + 1}`, x])]),
    ...refs.map((r) => [`leyenda de ${r.ref}`, r.leyenda])];
  for (const [campo, texto] of textos) {
    if (texto && HTML.test(texto)) p.push(problema("error", `${campo[0].toUpperCase()}${campo.slice(1)}: tiene código HTML; usa texto normal.`));
  }
  p.push(...validarClasificacion(lectura, segmentoTema));
  p.push(...validarDificultad(lectura));
  return p;
}

export function lecturasOrdenadas(tema) {
  return Object.entries(tema.lecturas || {})
    .map(([id, l]) => ({ ...l, id }))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id.localeCompare(b.id));
}

export function casosOrdenados(tema) {
  return Object.entries(tema.casos || {})
    .map(([id, c]) => ({ ...c, id }))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id.localeCompare(b.id));
}

export function imagenesOrdenadas(tema) {
  return Object.entries(tema.imagenes || {})
    .map(([id, i]) => ({ ...i, id }))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id.localeCompare(b.id));
}

export function validarTema(tema) {
  const imagenes = tema.imagenes || {};
  const r = { fuente: validarFuente(tema.fuente), imagenes: {}, casos: {}, lecturas: {}, tema: [], errores: 0, avisos: 0 };
  for (const img of imagenesOrdenadas(tema)) r.imagenes[img.id] = validarImagen(img, tema.fuente);
  const casos = casosOrdenados(tema);
  for (const c of casos) r.casos[c.id] = validarCaso(c, imagenes, tema.meta?.segmento);
  const lecturas = lecturasOrdenadas(tema);
  for (const l of lecturas) {
    r.lecturas[l.id] = validarLectura(l, imagenes, tema.meta?.segmento);
    if (tema.casos?.[l.id]) r.lecturas[l.id].push(problema("error", `El id «${l.id}» ya lo usa un caso.`));
  }
  if (!casos.length && !lecturas.length) r.tema.push(problema("error", "Todavía no hay casos."));
  if (casos.length >= 10) {
    const largos = casos.filter((c) => {
      const o = lista(c.opciones).map((x) => String(x).length);
      return Number.isInteger(c.correcta) && o[c.correcta] > Math.max(...o.filter((_, i) => i !== c.correcta));
    }).length;
    if (largos / casos.length > 0.35) r.tema.push(problema("aviso", `La correcta es la opción más larga en ${largos} de ${casos.length} casos.`));
  }
  // Mismos avisos que tools/validar: la dificultad es opcional, pero sin ella el tablero no ordena las filas.
  const sinNivelL = lecturas.filter((l) => !l.dificultad?.nivel).length;
  if (sinNivelL) r.tema.push(problema("aviso", `${sinNivelL} de ${lecturas.length} lecturas no tienen dificultad: cuentan como nivel 2.`));
  const sinNivel = casos.filter((c) => !c.dificultad?.nivel).length;
  if (casos.length && sinNivel) {
    r.tema.push(problema("aviso", `${sinNivel === casos.length ? "Ningún caso tiene" : `${sinNivel} de ${casos.length} casos no tienen`}`
      + " dificultad: el tablero los toma como nivel 2. Asígnala en el panel «Dificultad»."));
  }
  const niveles = casos.map((c) => c.dificultad?.nivel).filter(Boolean);
  if (niveles.length >= 10) {
    const [nivel, veces] = Object.entries(niveles.reduce((n, x) => ({ ...n, [x]: (n[x] || 0) + 1 }), {}))
      .sort((a, b) => b[1] - a[1])[0];
    if (veces / niveles.length > 0.7) {
      r.tema.push(problema("aviso", `${veces} de ${niveles.length} casos tienen dificultad ${nivel}: revisa que el nivel discrimine.`));
    }
  }
  const todos = [r.fuente, r.tema, ...Object.values(r.imagenes), ...Object.values(r.casos), ...Object.values(r.lecturas)].flat();
  r.errores = todos.filter((x) => x.tipo === "error").length;
  r.avisos = todos.filter((x) => x.tipo === "aviso").length;
  return r;
}

// Un caso está verificado si un radiólogo lo marcó y el autor no lo cambió después.
export function estadoVerificacion(caso, verificacion) {
  if (!verificacion) return "sin verificar";
  const base = verificacion.base || verificacion.fecha || 0;
  if (caso.actualizado && caso.actualizado > base) return "cambiado";
  return verificacion.decision === "problema" ? "problema" : "verificado";
}

// Arma paquete.json y fuentes.json con todos los casos del tema, listos para el repositorio.
// La verificación se añade al publicar en la web: aquí los casos salen sin revisor.
// Solo la publicación pasa las opciones:
// - «drive»: id de imagen → id del archivo en el Drive de quien publica. El .zip que se descarga lleva los
//   archivos y no apunta al Drive de nadie.
// - «publicador» ({ nombre, fecha }): quien publica. Completa la verificación de la licencia si vino vacía (un
//   .zip hecho por una IA suele traer solo la frase) y, si hay figuras en su Drive, queda como «alojada_por».
// La serie como la guarda el paquete: los bloques ya están en el Drive del autor desde que se armó la serie
// (serie_armar), así que publicar no los sube; aquí solo se les pone nombre de archivo, en orden.
export function serieParaPaquete(id, serie) {
  const drive = lista(serie.bloques_drive);
  return {
    tipo: serie.tipo,
    cortes: serie.cortes,
    por_bloque: serie.por_bloque,
    columnas: serie.columnas,
    lado: lista(serie.lado).slice(0, 2),
    clave: serie.clave,
    ...(serie.tipo === "cine" && serie.fps ? { fps: serie.fps } : {}),
    bloques: drive.map((_, i) => `${id}-b${i + 1}.jpg`),
    bloques_drive: drive,
  };
}

// Los ids de Drive de los bloques de las series que usa el tema: al publicar no van a la papelera.
export function bloquesEnDrive(tema, usadas) {
  return lista(usadas).flatMap((id) => lista(tema.imagenes?.[id]?.serie?.bloques_drive));
}

export function aPaquete(tema, version, { drive = {}, publicador = null } = {}) {
  const meta = tema.meta;
  const f = tema.fuente;
  const casos = casosOrdenados(tema);
  const lecturas = lecturasOrdenadas(tema);
  const usadas = new Set([...casos, ...lecturas].flatMap((c) => lista(c.imagenes).map((r) => r.ref)));
  const imagenes = {};
  for (const img of imagenesOrdenadas(tema)) {
    if (!usadas.has(img.id)) continue;
    const vacio = (v) => (v === undefined || v === "" ? null : v);
    imagenes[img.id] = {
      archivo: `${img.id}.jpg`,
      fuente: f.clave,
      figura: img.figura,
      leyenda_original: img.leyenda_original,
      modalidad: vacio(img.modalidad),
      paneles: lista(img.paneles).length
        ? lista(img.paneles).map((p) => ({ id: p.id || "único", ...(p.lado ? { lado: p.lado } : {}), plano: vacio(p.plano), secuencia: vacio(p.secuencia), condicion: vacio(p.condicion) }))
        : [{ id: "único", plano: null, secuencia: null, condicion: null }],
      marcas: lista(img.marcas).map((m) => ({ marca: m.marca, panel: vacio(m.panel), senala: m.senala })),
      modificaciones: lista(img.modificaciones),
      ...(img.notas ? { notas: img.notas } : {}),
      ...(drive[img.id] ? { drive: drive[img.id] } : {}),
      ...(img.serie ? { serie: serieParaPaquete(img.id, img.serie) } : {}),
    };
  }
  const actualizados = {};
  const casosPaquete = casos.map((c) => {
    actualizados[c.id] = c.actualizado || 0;
    return {
      id: c.id,
      tema: c.tema,
      ...(lista(c.clasificacion).length ? { clasificacion: clasificacionDe(c) } : {}),
      etiquetas: lista(c.etiquetas),
      tipo: c.tipo,
      enunciado: c.enunciado,
      imagenes: lista(c.imagenes).map((r) => ({ ref: r.ref, mostrar_en: r.mostrar_en })),
      opciones: lista(c.opciones),
      correcta: c.correcta,
      ...(c.barajar === false ? { barajar: false } : {}),
      ...(c.requiere_opciones === true ? { requiere_opciones: true } : {}),
      explicacion: c.explicacion,
      ...(c.perla ? { perla: c.perla } : {}),
      ...(normalizarDificultad(c.dificultad) ? { dificultad: normalizarDificultad(c.dificultad) } : {}),
      evidencia: lista(c.evidencia).map((e) => ({ fuente: f.clave, ubicacion: e.ubicacion, cita: e.cita })),
      estado: "publicado",
      autor: meta.autor_usuario,
      revisor: null,
    };
  });
  // Las lecturas van aparte de los casos, con su propia cuenta de cambios: el índice de la web cuenta sus sellos
  // por separado (app/publicado.js).
  const actualizadosLecturas = {};
  const lecturasPaquete = lecturas.map((l) => {
    actualizados[l.id] = l.actualizado || 0;
    actualizadosLecturas[l.id] = l.actualizado || 0;
    return aLectura(l, meta, f.clave);
  });
  const paquete = {
    $schema: "../../../schema/paquete.schema.json",
    id: meta.id,
    titulo: meta.titulo,
    ...(meta.descripcion ? { descripcion: meta.descripcion } : {}),
    segmento: meta.segmento,
    modalidades: lista(meta.modalidades).length ? lista(meta.modalidades) : ["RM"],
    idioma: "es",
    version,
    personas: { [meta.autor_usuario]: meta.autor_nombre },
    imagenes,
    casos: casosPaquete,
    ...(lecturasPaquete.length ? { lecturas: lecturasPaquete } : {}),
  };
  // Lo que no aplica va como null, no como texto vacío: el esquema pide un DOI o un enlace válidos, o null.
  const { clave, ...resto } = f;
  const verificacion = { ...(resto.verificacion || {}) };
  if (publicador) {
    verificacion.fecha = verificacion.fecha || publicador.fecha;
    verificacion.por = verificacion.por || publicador.nombre;
  }
  const fuente = {
    ...resto,
    doi: resto.doi || null,
    licencia_url: resto.licencia_url || null,
    modificaciones_permitidas: !LICENCIAS.find((l) => l.valor === f.licencia)?.nd,
    verificacion,
    ...(publicador && Object.keys(drive).length ? { alojada_por: publicador.nombre } : {}),
  };
  const fuentes = { $schema: "../../../schema/fuentes.schema.json", [clave]: fuente };
  return { paquete, fuentes, imagenesUsadas: [...usadas], actualizados, actualizadosLecturas };
}

// La entrada de «indice_publicado», la lista corta que lee la portada: la escriben igual el estudio y el servidor
// MCP. Los casos y las lecturas se cuentan aparte, y cada grupo con sus fechas de cambio, porque la web cuenta
// los sellos de cada uno por separado (indiceEnVivo() en app/publicado.js). «fecha» la pone quien escribe.
export function entradaIndice(paquete, version, actualizados, actualizadosLecturas = {}, { oculto = false } = {}) {
  const deCasos = Object.fromEntries(Object.entries(actualizados || {}).filter(([id]) => !(id in actualizadosLecturas)));
  const lecturas = lista(paquete.lecturas).length;
  return {
    titulo: paquete.titulo,
    segmento: paquete.segmento,
    modalidades: paquete.modalidades || [],
    version,
    casos: lista(paquete.casos).length,
    actualizados: deCasos,
    ...(lecturas ? { lecturas, actualizados_lecturas: actualizadosLecturas } : {}),
    ...(oculto ? { oculto: true } : {}),
  };
}

// Una lectura del estudio en la forma del paquete. Lo vacío no viaja: el esquema no admite textos vacíos.
function aLectura(l, meta, claveFuente) {
  const textoLimpio = (v) => String(v ?? "").trim();
  const listaLimpia = (v) => lista(v).map(textoLimpio).filter(Boolean);
  return {
    id: l.id,
    tema: l.tema,
    presentacion: l.presentacion,
    ...(lista(l.clasificacion).length ? { clasificacion: clasificacionDe(l) } : {}),
    ...(listaLimpia(l.etiquetas).length ? { etiquetas: listaLimpia(l.etiquetas) } : {}),
    imagenes: lista(l.imagenes).map((r) => ({
      ref: r.ref, mostrar_en: r.mostrar_en === "respuesta" ? "respuesta" : "pregunta",
      ...(textoLimpio(r.leyenda) ? { leyenda: textoLimpio(r.leyenda) } : {}),
    })),
    preguntas: lista(l.preguntas).map((q) => ({
      tipo: q.tipo,
      pregunta: textoLimpio(q.pregunta),
      respuesta: textoLimpio(q.respuesta),
      ...(listaLimpia(q.puntos_clave).length ? { puntos_clave: listaLimpia(q.puntos_clave) } : {}),
      ...(listaLimpia(q.aceptadas).length ? { aceptadas: listaLimpia(q.aceptadas) } : {}),
    })),
    ...(textoLimpio(l.explicacion) ? { explicacion: textoLimpio(l.explicacion) } : {}),
    ...(listaLimpia(l.perlas).length ? { perlas: listaLimpia(l.perlas) } : {}),
    ...(normalizarDificultad(l.dificultad) ? { dificultad: normalizarDificultad(l.dificultad) } : {}),
    evidencia: lista(l.evidencia).map((e) => ({ fuente: claveFuente, ubicacion: e.ubicacion, cita: e.cita })),
    estado: "publicado",
    autor: meta.autor_usuario,
    revisor: null,
  };
}

// Una lectura de un paquete (o de lo que devuelve una IA) en la forma del estudio. Lo que no reconoce se cae.
export function deLectura(l, imagenes, desconocidas = [], porDefecto = "ia") {
  const texto = (v) => (v === null || v === undefined ? "" : String(v));
  const clasificacion = normalizarClasificacion(l.clasificacion, desconocidas);
  return {
    tema: texto(l.tema),
    presentacion: texto(l.presentacion),
    ...(clasificacion.length ? { clasificacion } : {}),
    etiquetas: lista(l.etiquetas).map(texto).filter(Boolean),
    imagenes: lista(l.imagenes)
      .filter((r) => r && imagenes[r.ref])
      .map((r) => ({ ref: r.ref, mostrar_en: r.mostrar_en === "respuesta" ? "respuesta" : "pregunta", ...(r.leyenda ? { leyenda: texto(r.leyenda) } : {}) })),
    preguntas: lista(l.preguntas).map((q) => ({
      tipo: TIPOS_PREGUNTA[q?.tipo] ? q.tipo : "otra",
      pregunta: texto(q?.pregunta),
      respuesta: texto(q?.respuesta),
      puntos_clave: lista(q?.puntos_clave).map(texto).filter(Boolean),
      aceptadas: lista(q?.aceptadas).map(texto).filter(Boolean),
    })),
    explicacion: texto(l.explicacion),
    perlas: lista(l.perlas).map(texto).filter(Boolean),
    ...(normalizarDificultad(l.dificultad, porDefecto) ? { dificultad: normalizarDificultad(l.dificultad, porDefecto) } : {}),
    evidencia: lista(l.evidencia).map((e) => ({ ubicacion: texto(e?.ubicacion), cita: texto(e?.cita) })),
  };
}

// Lo contrario de aPaquete(): de paquete.json + fuentes.json a la forma que usa el estudio.
// El formato es el mismo que el del repositorio, así que un .zip vale igual venga de donde venga:
// de otra copia de RadQuiz, de una carpeta de temas/ o de una IA que lo armó desde el PDF.
// Lo que la fuente no dice viaja como null y aquí vuelve a ser «vacío», que es lo que espera el editor.
// En la ficha, además, «null» escrito como texto es vacío: una IA que arma el JSON suele escribirlo así,
// y si se cuela el lector acaba viendo «null» donde debería no haber nada.
export function dePaquete(paquete, fuentes) {
  const texto = (v) => (v === null || v === undefined ? "" : String(v));
  const dato = (v) => (["null", "none", "n/a"].includes(texto(v).trim().toLowerCase()) ? "" : texto(v));
  const claves = Object.keys(fuentes || {}).filter((k) => k !== "$schema");
  const clave = claves[0] || "fuente";
  const f = (fuentes || {})[clave] || {};
  const fuente = {
    clave,
    tipo: TIPOS_FUENTE.some((t) => t.valor === f.tipo) ? f.tipo : "articulo",
    cita: texto(f.cita),
    credito: texto(f.credito),
    doi: texto(f.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//, ""),
    url: texto(f.url),
    titular: texto(f.titular),
    licencia: texto(f.licencia),
    licencia_url: texto(f.licencia_url) || LICENCIAS.find((l) => l.valor === f.licencia)?.url || "",
    modificaciones_permitidas: !LICENCIAS.find((l) => l.valor === f.licencia)?.nd,
    verificacion: {
      fecha: texto(f.verificacion?.fecha),
      por: texto(f.verificacion?.por),
      donde: texto(f.verificacion?.donde),
    },
  };

  const imagenes = {};
  let orden = 0;
  for (const [id, img] of Object.entries(paquete.imagenes || {})) {
    orden += 1;
    imagenes[id] = {
      archivo: texto(img.archivo) || `${id}.jpg`,
      figura: texto(img.figura),
      leyenda_original: texto(img.leyenda_original),
      modalidad: dato(img.modalidad),
      paneles: lista(img.paneles).map((p) => ({
        id: texto(p.id) || "único", lado: dato(p.lado), plano: dato(p.plano),
        secuencia: dato(p.secuencia), condicion: dato(p.condicion),
      })),
      marcas: lista(img.marcas).map((m) => ({ marca: texto(m.marca), panel: dato(m.panel), senala: texto(m.senala) })),
      modificaciones: lista(img.modificaciones).map(texto),
      ...(img.notas ? { notas: texto(img.notas) } : {}),
      orden,
    };
    if (!imagenes[id].paneles.length) imagenes[id].paneles = [{ id: "único", lado: "", plano: "", secuencia: "", condicion: "" }];
  }

  const casos = {};
  const desconocidas = [];
  let n = 0;
  for (const c of lista(paquete.casos)) {
    n += 1;
    let id = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id || "") ? c.id : `caso-${String(n).padStart(2, "0")}`;
    while (casos[id]) id = `${id}b`;
    const clasificacion = normalizarClasificacion(c.clasificacion, desconocidas);
    casos[id] = {
      tema: texto(c.tema),
      ...(clasificacion.length ? { clasificacion } : {}),
      tipo: c.tipo === "concepto" ? "concepto" : "imagen",
      enunciado: texto(c.enunciado),
      imagenes: lista(c.imagenes)
        .filter((r) => imagenes[r.ref])
        .map((r) => ({ ref: r.ref, mostrar_en: r.mostrar_en === "respuesta" ? "respuesta" : "pregunta" })),
      opciones: lista(c.opciones).map(texto),
      correcta: Number.isInteger(c.correcta) ? c.correcta : -1,
      ...(c.barajar === false ? { barajar: false } : {}),
      ...(c.requiere_opciones === true ? { requiere_opciones: true } : {}),
      explicacion: texto(c.explicacion),
      perla: texto(c.perla),
      ...(normalizarDificultad(c.dificultad, "ia") ? { dificultad: normalizarDificultad(c.dificultad, "ia") } : {}),
      // «fuente» se cae: en el estudio hay una sola por tema y se guarda aparte.
      evidencia: lista(c.evidencia).map((e) => ({ ubicacion: texto(e.ubicacion), cita: texto(e.cita) })),
      etiquetas: lista(c.etiquetas).map(texto).filter(Boolean),
      orden: n,
    };
  }

  const lecturas = {};
  let m = 0;
  for (const l of lista(paquete.lecturas)) {
    m += 1;
    let id = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(l?.id || "") ? l.id : `lectura-${String(m).padStart(2, "0")}`;
    while (lecturas[id] || casos[id]) id = `${id}b`;
    lecturas[id] = { ...deLectura(l || {}, imagenes, desconocidas), orden: m };
  }

  const meta = {
    id: texto(paquete.id),
    titulo: texto(paquete.titulo),
    descripcion: texto(paquete.descripcion),
    segmento: idSegmento(paquete.segmento) || texto(paquete.segmento),
    modalidades: lista(paquete.modalidades).map(texto).filter(Boolean),
    version: texto(paquete.version) || "0.1.0",
  };
  // «desconocidas»: clasificaciones que no están en la lista y no entraron. Se enseñan antes de crear el tema.
  return { meta, fuente, imagenes, casos, lecturas, desconocidas: [...new Set(desconocidas)] };
}

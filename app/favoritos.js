// RadQuiz — los favoritos: los casos que el residente marcó con el corazón, en el Scroll infinito o en la práctica.
//
// Viven solo en este aparato (localStorage, «radquiz.favoritos.v1»), como el avance: nada sale a Firebase y no hay
// cuentas (decisión del 2026-10-01). Para llevarlos a otro aparato hay un enlace con la lista (exportar/importar).
//
// Por caso se guarda lo justo para mostrar la miniatura en «Tus favoritos» sin cargar el tema:
//   «<segmento>/<tema>:<caso>» → { t, titulo (del tema), tema (subtema del caso), drive (figura de la pregunta),
//                                  texto (el principio del enunciado), nivel }
// El subtema puede delatar la respuesta: la lista solo lo muestra si el caso ya se respondió.

const CLAVE = "radquiz.favoritos.v1";
const RUTA = /^[a-z-]+\/[a-z0-9]+(-[a-z0-9]+)*$/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DRIVE = /^[A-Za-z0-9_-]{10,}$/;

export const claveFavorito = (ruta, id) => `${ruta}:${id}`;

export function partirClave(clave) {
  const [ruta, id] = String(clave || "").split(":");
  return RUTA.test(ruta || "") && ID.test(id || "") ? { ruta, id } : null;
}

function leerTodo() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (datos && typeof datos === "object" && datos.casos && typeof datos.casos === "object") return datos;
  } catch { /* ilegible o sin almacenamiento */ }
  return { casos: {} };
}

function guardarTodo(datos) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
    return true;
  } catch {
    return false;   // ventana privada o almacenamiento lleno: el corazón no se queda
  }
}

// La lista, del último marcado al primero: [{ clave, ruta, id, t, titulo, tema, drive, texto, nivel }].
export function leerFavoritos() {
  return Object.entries(leerTodo().casos)
    .map(([clave, f]) => ({ ...f, clave, ...partirClave(clave) }))
    .filter((f) => f.ruta)
    .sort((a, b) => (b.t || 0) - (a.t || 0));
}

export const esFavorito = (clave) => Boolean(leerTodo().casos[clave]);
export const cuantosFavoritos = () => Object.keys(leerTodo().casos).length;

// Lo que se guarda de un caso, para la lista: título del tema, subtema, la figura de la pregunta (el id de Drive o,
// si la figura está en el sitio, su ruta) y el comienzo del enunciado. «imagen» es la de app/publicado.js.
const RUTA_SITIO = /^temas\/[a-z0-9/._%-]+$/i;
export function fichaFavorito(caso, paquete, imagen) {
  const ref = (caso.imagenes || []).find((r) => r.mostrar_en === "pregunta");
  const drive = ref ? paquete.imagenes?.[ref.ref]?.drive : null;
  const src = ref && !drive && imagen ? String(imagen(ref.ref) || "") : "";
  const texto = String(caso.enunciado || "").replace(/[*_#>`]/g, "").replace(/\s+/g, " ").trim();
  return {
    titulo: String(paquete.titulo || "").slice(0, 160),
    tema: String(caso.tema || "").slice(0, 160),
    ...(drive && DRIVE.test(drive) ? { drive } : {}),
    ...(RUTA_SITIO.test(src) ? { src } : {}),
    texto: texto.length > 140 ? `${texto.slice(0, 137)}…` : texto,
    ...(Number.isInteger(caso.dificultad?.nivel) ? { nivel: caso.dificultad.nivel } : {}),
  };
}

// Marca o desmarca; devuelve si quedó como favorito (o null si no se pudo guardar).
export function alternarFavorito(clave, ficha) {
  const datos = leerTodo();
  if (datos.casos[clave]) {
    delete datos.casos[clave];
    return guardarTodo(datos) ? false : null;
  }
  datos.casos[clave] = { ...ficha, t: Date.now() };
  return guardarTodo(datos) ? true : null;
}

export function quitarFavorito(clave) {
  const datos = leerTodo();
  const antes = datos.casos[clave];
  if (!antes) return null;
  delete datos.casos[clave];
  guardarTodo(datos);
  return antes;   // para «Deshacer»
}

export function restaurarFavorito(clave, ficha) {
  const datos = leerTodo();
  datos.casos[clave] = ficha;
  guardarTodo(datos);
}

// ------------------------------------------------------------------ llevarlos a otro aparato
// Un enlace con la lista agrupada por tema: «torax/glosario-x:c1.c2~abdomen/y:c7». Solo claves: la miniatura y el
// título se completan al abrir cada caso en el otro aparato.
export function exportarFavoritos(lista = leerFavoritos()) {
  const porRuta = new Map();
  for (const f of [...lista].reverse()) {   // del más viejo al más nuevo: al importar, conservan su orden
    if (!porRuta.has(f.ruta)) porRuta.set(f.ruta, []);
    porRuta.get(f.ruta).push(f.id);
  }
  return [...porRuta].map(([ruta, ids]) => `${ruta}:${ids.join(".")}`).join("~");
}

export function leerExportados(texto) {
  const claves = [];
  for (const grupo of String(texto || "").split("~")) {
    const [ruta, ids] = grupo.split(":");
    if (!RUTA.test(ruta || "")) continue;
    for (const id of String(ids || "").split(".")) if (ID.test(id)) claves.push(claveFavorito(ruta, id));
  }
  return [...new Set(claves)].slice(0, 2000);
}

// Agrega los que falten, sin tocar los que ya estaban; devuelve cuántos agregó.
export function importarFavoritos(claves) {
  const datos = leerTodo();
  let n = 0;
  const ahora = Date.now();
  claves.forEach((clave, i) => {
    if (datos.casos[clave] || !partirClave(clave)) return;
    datos.casos[clave] = { t: ahora - (claves.length - i), titulo: "", tema: "", texto: "" };
    n += 1;
  });
  if (n) guardarTodo(datos);
  return n;
}

// Completa la ficha de un favorito importado (o viejo) cuando se carga su caso.
export function completarFavorito(clave, ficha) {
  const datos = leerTodo();
  const f = datos.casos[clave];
  if (!f) return;
  const nueva = { ...f, ...ficha, t: f.t };
  if (JSON.stringify(nueva) === JSON.stringify(f)) return;
  datos.casos[clave] = nueva;
  guardarTodo(datos);
}

// Otra pestaña marcó o quitó un favorito: se avisa para repintar los corazones.
export function alCambiarFavoritos(funcion) {
  addEventListener("storage", (e) => { if (e.key === CLAVE) funcion(); });
}

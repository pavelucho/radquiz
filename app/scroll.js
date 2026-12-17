// RadQuiz — Scroll infinito: un caso por pantalla, se responde y se desliza hacia arriba para el siguiente, como en
// las redes, pero hecho para aprender. Sale de los casos ya publicados de todos los temas (o de un filtro), con la
// figura, el enunciado y las opciones; al responder, la explicación y la perla en la misma tarjeta.
//
// - El orden (qué caso viene después) lo decide app/scroll-logica.js: intercala temas, mezcla nuevos con repaso
//   espaciado, hace volver los fallados y nunca se acaba.
// - El desplazamiento es el del navegador: un contenedor con scroll-snap, una tarjeta por gesto. La explicación se lee
//   desplazando dentro de la tarjeta; al llegar al final, el gesto siguiente pasa de caso.
// - Los temas se cargan por partes: al entrar, dos o tres; después, de a uno, cuando quedan pocos temas con casos
//   nuevos. Bajar los 20 temas de una vez serían unos 5 MB.
// - Solo hay contenido en las tarjetas cercanas a la actual (3 a cada lado): las demás quedan vacías, del mismo alto,
//   para que un celular viejo no se quede sin memoria con las figuras.
// - Lo respondido va al mismo avance que la práctica (app/avance.js): la portada lo cuenta. Los favoritos (♥), en
//   app/favoritos.js. Todo queda en este aparato.
//
// Direcciones: scroll.html (todos los temas), ?segmento=…&area=…&q=… o ?tema=… (un filtro), ?caso=<ruta>:<id> (un
// caso compartido, primero), ?favoritos=1[&desde=<clave>] (solo los favoritos), ?ver=favoritos (la lista).
import { $, esc, md, credito, sello, barajar, SEGMENTOS, nivelDe, origenPublico } from "./comun.js";
import { AREAS } from "./areas.js";
import { cargarPaquete, indicesDeCasos } from "./publicado.js";
import { cargarIndice } from "./catalogo.js";
import {
  criterioDe, hayCriterio, consultaDe, nombreCriterio, indicePorRuta, temasPara, coincide, resumenCaso, parejasDe,
} from "./cuestionario.js";
import { activarAmpliacion } from "./ampliar.js";
import { reportar } from "./reportar.js";
import { vibrar } from "./efectos.js";
import { movimientoActivo } from "./movimiento.js";
import { miniaturaDrive } from "./drive.js";
import { qrDataURI } from "./qr.js";
import { huella, leerAvance, guardarAvance, leerModo, guardarModo, estadoDe, anotar, contar } from "./avance.js";
import {
  claveFavorito, partirClave, leerFavoritos, esFavorito, cuantosFavoritos, fichaFavorito, alternarFavorito,
  quitarFavorito, restaurarFavorito, exportarFavoritos, leerExportados, importarFavoritos, completarFavorito,
  alCambiarFavoritos,
} from "./favoritos.js";
import * as L from "./scroll-logica.js";

const LETRAS = "ABCDE";
const ADELANTE = 2;          // tarjetas armadas por delante de la actual
const RANGO = 3;             // tarjetas con contenido a cada lado de la actual
const PREF = "radquiz.scroll.pref";
const SESION = "radquiz.scroll.v1:";
const CACHE_TEMAS = "radquiz.scroll.temas";
const VENCE_SESION = 6 * 3600e3;   // tras 6 horas sin abrirlo, la sesión empieza de nuevo (el avance queda)
const ESPERA_INICIAL = 6000;
const MAX_QR = 200;          // bytes que entran en el QR de versión 10 de app/qr.js (con margen)

const params = new URLSearchParams(location.search);
const vista = params.get("ver") === "favoritos" ? "favoritos" : "feed";
const modoFavoritos = vista === "feed" && params.get("favoritos") === "1";
const tema = /^[a-z-]+\/[a-z0-9]+(-[a-z0-9]+)*$/.test(params.get("tema") || "") ? params.get("tema") : "";
const criterio = criterioDe(params);
const pedido = [params.get("caso"), params.get("desde")].find((c) => partirClave(c)) || null;
const claveModo = modoFavoritos ? "favoritos" : [tema ? `tema=${tema}` : "", consultaDe(criterio)].filter(Boolean).join("&") || "todo";

const feed = $("#feed");

// ------------------------------------------------------------------ almacenamiento
function leerJSON(clave, defecto) {
  try {
    const v = JSON.parse(localStorage.getItem(clave) || "null");
    return v ?? defecto;
  } catch { return defecto; }
}
function guardarJSON(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
}

let pref = { texto: false, verificados: false, ...leerJSON(PREF, {}) };
let textoForzado = false;   // el filtro solo tiene preguntas de texto: entran aunque «sin imagen» esté apagado
let modo = leerModo();      // "alt" o "sin", el mismo de la práctica
const cacheTemas = leerJSON(CACHE_TEMAS, {});   // ruta → { v, img, total }: cuántos casos con figura tiene cada tema

// ------------------------------------------------------------------ estado
let temas = [];
let temaPorRuta = new Map();
let indices = new Map();
let rutasCandidatas = [];
const datosDe = new Map();     // ruta → { paquete, fuentes, imagen }
const cargando = new Map();    // ruta → promesa
const fallidos = new Set();
const catalogo = new Map();    // clave → entrada (app/scroll-logica.js), solo lo que entra con los filtros
const casoDe = new Map();      // clave → caso
let excluidosPorTexto = 0;
const avances = new Map();     // ruta → avance (app/avance.js), en memoria
let sesion = L.nuevaSesion();
const tarjetas = [];
let actual = -1;
let masLejos = -1;             // la tarjeta más avanzada que se llegó a ver (se puede volver atrás)
let actualDesde = 0;           // cuándo la actual llegó a la vista
let secuencia = [];            // modo favoritos: las claves, en orden
let iFav = 0;
let favoritosAvisado = false;

const avanceDe = (ruta) => {
  if (!avances.has(ruta)) avances.set(ruta, leerAvance(ruta));
  return avances.get(ruta);
};
addEventListener("storage", (e) => { if (e.key?.startsWith("radquiz.avance.v1:")) avances.delete(e.key.slice(18)); });

function info(e) {
  const caso = casoDe.get(e.clave);
  const r = avanceDe(e.ruta).casos[e.id];
  const estado = estadoDe(caso, r);
  return estado ? { estado, t: r.t, k: r.k, n: r.n } : {};
}

// ------------------------------------------------------------------ pequeñas piezas
function aviso(texto, { accion = null, malo = false, ms = 3200 } = {}) {
  document.querySelectorAll(".toast.scroll-toast").forEach((t) => t.remove());
  const t = document.createElement("div");
  t.className = `toast scroll-toast${malo ? " malo" : ""}`;
  t.setAttribute("role", "status");
  t.innerHTML = `<span>${esc(texto)}</span>`;
  if (accion) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "enlace";
    b.textContent = accion.texto;
    b.onclick = () => { accion.hacer(); t.remove(); };
    t.append(b);
  }
  document.body.append(t);
  setTimeout(() => t.remove(), accion ? ms + 2500 : ms);
}

const CORAZON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.6 13A4.7 4.7 0 0 1 11.3 6.4l.7.7.7-.7A4.7 4.7 0 0 1 19.4 13Z"/></svg>`;
function corazonHTML(clave, extra = "") {
  const si = esFavorito(clave);
  return `<button type="button" class="corazon${si ? " activo" : ""}${extra}" data-a="favorito" aria-pressed="${si}"
    aria-label="${si ? "Quitar de tus favoritos" : "Guardar en tus favoritos"}" title="${si ? "En tus favoritos" : "Guardar en tus favoritos"} (F)">${CORAZON}</button>`;
}

function pintarNumeroFavoritos() {
  const n = cuantosFavoritos();
  $("#n-favoritos").textContent = n ? String(n) : "";
  $("#ir-favoritos").setAttribute("aria-label", n ? `Tus favoritos: ${n}` : "Tus favoritos");
}

function enlaceCompartible(ruta) {
  return `${origenPublico()}${new URL(ruta, location.href).pathname}`;
}

function nombreFiltro() {
  if (modoFavoritos) return "Tus favoritos";
  const partes = [];
  if (tema) partes.push(temaPorRuta.get(tema)?.titulo || "Un tema");
  if (hayCriterio(criterio)) partes.push(nombreCriterio(criterio));
  return partes.join(" · ") || "Todos los temas";
}

// ------------------------------------------------------------------ catálogo y temas
const segmentoDe = (caso, paquete) => (parejasDe(caso, paquete.segmento)[0] || paquete.segmento).split("/")[0];

function entra(e, caso, paquete) {
  if (modoFavoritos) return secuencia.includes(e.clave);
  if (!e.conImagen && !pref.texto && !textoForzado) return false;
  if (pref.verificados && !caso.revisor) return false;
  if (hayCriterio(criterio) && !coincide(resumenCaso(caso, paquete.segmento), criterio, paquete.titulo)) return false;
  return true;
}

function incorporar(ruta, datos) {
  const { paquete } = datos;
  const publicados = (paquete.casos || []).filter((c) => c.estado === "publicado");
  let conImagen = 0;
  for (const caso of publicados) {
    const e = L.entradaDe(ruta, paquete, caso, {
      segmento: segmentoDe(caso, paquete), nivel: nivelDe(caso), areas: parejasDe(caso, paquete.segmento),
    });
    casoDe.set(e.clave, caso);
    if (e.conImagen) conImagen += 1;
    else if (!pref.texto && !textoForzado && (!hayCriterio(criterio) || coincide(resumenCaso(caso, paquete.segmento), criterio, paquete.titulo))) excluidosPorTexto += 1;
    if (entra(e, caso, paquete)) catalogo.set(e.clave, e);
  }
  cacheTemas[ruta] = { v: paquete.version, img: conImagen, total: publicados.length };
  guardarJSON(CACHE_TEMAS, cacheTemas);
}

// Al cambiar los filtros: el catálogo se arma otra vez con los temas ya cargados.
function reconstruir() {
  catalogo.clear();
  excluidosPorTexto = 0;
  for (const [ruta, datos] of datosDe) incorporar(ruta, datos);
}

function cargarTema(ruta) {
  if (datosDe.has(ruta)) return Promise.resolve(datosDe.get(ruta));
  if (cargando.has(ruta)) return cargando.get(ruta);
  const promesa = cargarPaquete(ruta).then((datos) => {
    datosDe.set(ruta, datos);
    incorporar(ruta, datos);
    return datos;
  }, () => {
    fallidos.add(ruta);
    return null;
  }).finally(() => cargando.delete(ruta));
  cargando.set(ruta, promesa);
  return promesa;
}

// Cuántos casos podrían salir de un tema que todavía no se cargó: del índice de casos (con el filtro) y, si este
// aparato ya lo cargó otra vez, la proporción de casos con figura.
function estimar(ruta) {
  const t = temaPorRuta.get(ruta);
  if (!t) return 1;
  const ind = indices.get(ruta);
  let n = ind ? Object.values(ind.casos).filter((r) => !hayCriterio(criterio) || coincide(r, criterio, t.titulo)).length
    : (t.casos?.publicado || 0);
  const c = cacheTemas[ruta];
  if (!pref.texto && !textoForzado && c && c.v === t.version && c.total) n = Math.round((n * c.img) / c.total);
  return n;
}

const pendientes = () => rutasCandidatas.filter((r) => !datosDe.has(r) && !fallidos.has(r) && !cargando.has(r));

// Que haya al menos tres temas cargados con casos nuevos y, además, uno más cada 4 casos de esta visita hasta tenerlos todos:
// con solo tres temas, el scroll pasaría cientos de casos sin cambiar de segmento.
const TEMAS_AL_EMPEZAR = 3;
const CASOS_POR_TEMA_NUEVO = 4;
async function asegurarTemas() {
  if (modoFavoritos) return;
  const faltan = () => L.temasConNuevos(catalogo, sesion, info).size < TEMAS_AL_EMPEZAR
    || datosDe.size < TEMAS_AL_EMPEZAR + Math.floor((L.posicionSiguiente(sesion) - inicioVisita) / CASOS_POR_TEMA_NUEVO);
  while (faltan() && pendientes().length && !cargando.size) {
    const ruta = L.elegirTema(pendientes(), estimar);
    if (!ruta) return;
    await cargarTema(ruta);
  }
}

// Espera a que terminen n de las promesas (o a que pase el tiempo, con al menos una).
function primeras(promesas, n, ms) {
  return new Promise((listo) => {
    let hechas = 0;
    if (!promesas.length) return listo();
    const fin = () => { hechas += 1; if (hechas >= n) listo(); };
    promesas.forEach((p) => p.then(fin, fin));
    setTimeout(() => { if (hechas) listo(); else promesas[0].then(listo, listo); }, ms);
  });
}

// ------------------------------------------------------------------ la sesión guardada
let guardarPendiente = 0;
let noGuardar = false;       // «Empezar de nuevo»: lo borrado no se vuelve a escribir al salir
function guardarSesion() {
  clearTimeout(guardarPendiente);
  guardarPendiente = setTimeout(guardarYa, 250);
}
function guardarYa() {
  clearTimeout(guardarPendiente);
  if (noGuardar || vista !== "feed") return;
  const t = tarjetas[actual];
  guardarJSON(SESION + claveModo, {
    sesion: L.paraGuardar(sinPorVer()),
    actual: t?.tipo === "caso" ? t.clave : null,
    t: Date.now(),
  });
}

// La sesión sin las tarjetas que se armaron por adelantado y no se llegaron a ver: al volver no cuentan como vistas.
function sinPorVer() {
  let ultima = inicioVisita - 1;
  for (const t of tarjetas) if (t.i <= masLejos && t.tipo === "caso") ultima = Math.max(ultima, t.pos);
  const copia = JSON.parse(JSON.stringify(sesion));
  while (copia.historial.length && L.posicionSiguiente(copia) - 1 > ultima) L.quitarUltimo(copia);
  return copia;
}
addEventListener("pagehide", guardarYa);
document.addEventListener("visibilitychange", () => { if (document.hidden) guardarYa(); });

function leerSesion() {
  const g = leerJSON(SESION + claveModo, null);
  if (!g || !L.sesionValida(g.sesion) || Date.now() - (g.t || 0) > VENCE_SESION) return null;
  return g;
}

// ------------------------------------------------------------------ tarjetas
const observador = new IntersectionObserver((entradas) => {
  let mejor = null;
  for (const e of entradas) if (e.isIntersecting && (!mejor || e.intersectionRatio > mejor.intersectionRatio)) mejor = e;
  if (mejor) ponerActual(Number(mejor.target.dataset.i));
}, { root: feed, threshold: [0.6] });

function nuevaTarjeta(datos) {
  feed.querySelector(".feed-cargando")?.remove();
  const t = { ...datos, i: tarjetas.length, pintada: false };
  const el = document.createElement("article");
  el.className = `tarjeta tarjeta-${t.tipo}`;
  el.dataset.i = String(t.i);
  el.setAttribute("aria-posinset", String(t.i + 1));
  el.setAttribute("aria-setsize", "-1");
  if (t.tipo === "caso") el.setAttribute("aria-labelledby", `stem-${t.i}`);
  t.el = el;
  tarjetas.push(t);
  feed.append(el);
  observador.observe(el);
  if (actual < 0 || Math.abs(t.i - actual) <= RANGO) pintar(t);
  return t;
}

function pintar(t) {
  if (t.tipo === "caso") pintarCaso(t);
  else t.el.innerHTML = `<div class="t-pausa">${t.tipo === "corte" ? corteHTML(t) : t.tipo === "fin" ? finHTML(t) : avisoHTML(t)}</div>`;
  t.pintada = true;
}

function vaciar(t) {
  if (!t.pintada) return;
  t.el.replaceChildren();
  t.pintada = false;
}

function virtualizar() {
  for (const t of tarjetas) {
    if (Math.abs(t.i - actual) <= RANGO) { if (!t.pintada) pintar(t); } else vaciar(t);
  }
}

// Revelada sin calificar, sigue sin alternativas aunque cambie el modo: si no, se respondería con las opciones después
// de haber visto la respuesta.
const esLibre = (t) => (t.resp ? t.resp.m === "sin" : t.revelada || (modo === "sin" && !t.caso.requiere_opciones));
const estaRevelado = (t) => Boolean(t.resp) || (esLibre(t) && t.revelada);

function ordenDe(t) {
  if (!t.orden) {
    const indices = t.caso.opciones.map((_, i) => i);
    t.orden = t.caso.barajar === false ? indices : barajar(indices);
  }
  return t.orden;
}

function refsDe(t) {
  const revelado = estaRevelado(t);
  const refs = (t.caso.imagenes || []).filter((r) => r.mostrar_en === "pregunta" || revelado);
  return [...refs.filter((r) => r.mostrar_en === "pregunta"), ...refs.filter((r) => r.mostrar_en !== "pregunta")];
}

function figuraHTML(t, ref, n) {
  const { paquete, fuentes, imagen } = datosDe.get(t.ruta);
  const ficha = paquete.imagenes?.[ref.ref];
  if (!ficha) return `<figure class="t-fig" data-n="${n}"><p class="cap">Falta la imagen ${esc(ref.ref)}</p></figure>`;
  return `<figure class="t-fig" data-n="${n}"><div class="t-marco"><img src="${esc(imagen(ref.ref))}"
      alt="${esc(ficha.figura)}${ref.mostrar_en === "pregunta" ? "" : " (de la respuesta)"}" data-zoom decoding="async" draggable="false"></div>
    <figcaption class="t-credito" title="Toca para ver el crédito entero">${credito(ficha, fuentes[ficha.fuente])}</figcaption></figure>`;
}

// Con más de una figura (al responder se agregan las de la respuesta), un selector sobre ellas: Caso | Respuesta.
function selectorHTML(refs) {
  if (refs.length < 2) return "";
  let resp = 0;
  const totalResp = refs.filter((r) => r.mostrar_en !== "pregunta").length;
  return `<div class="t-selector" role="group" aria-label="Figuras">${refs.map((r, n) => {
    const nombre = r.mostrar_en === "pregunta" ? "Caso" : `Respuesta${totalResp > 1 ? ` ${++resp}` : ""}`;
    return `<button type="button" data-a="figura" data-n="${n}" aria-pressed="${n === 0}">${nombre}</button>`;
  }).join("")}</div>`;
}

function pintarFiguras(t) {
  const refs = refsDe(t);
  let caja = t.el.querySelector(".t-figura");
  if (!refs.length) { caja?.remove(); return; }
  if (!caja) {
    t.el.insertAdjacentHTML("afterbegin", `<div class="t-figura"><div class="t-carrusel"></div></div>`);
    caja = t.el.querySelector(".t-figura");
    caja.querySelector(".t-carrusel").addEventListener("scroll", () => marcarSelector(t), { passive: true });
  }
  const carrusel = caja.querySelector(".t-carrusel");
  const hay = carrusel.children.length;
  // Solo se agregan las que faltan: la figura que ya está no se vuelve a crear (no parpadea).
  if (hay !== refs.length) {
    if (hay > refs.length) carrusel.replaceChildren();
    carrusel.insertAdjacentHTML("beforeend", refs.slice(carrusel.children.length).map((r, k) => figuraHTML(t, r, carrusel.children.length + k)).join(""));
  }
  caja.querySelector(".t-selector")?.remove();
  caja.insertAdjacentHTML("beforeend", selectorHTML(refs));
  caja.classList.toggle("varias", refs.length > 1);
}

function marcarSelector(t) {
  const carrusel = t.el.querySelector(".t-carrusel");
  if (!carrusel) return;
  const n = Math.round(carrusel.scrollLeft / Math.max(1, carrusel.clientWidth));
  t.el.querySelectorAll(".t-selector button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.n) === n)));
}

function irAFigura(t, n) {
  const carrusel = t.el.querySelector(".t-carrusel");
  if (!carrusel) return;
  const max = carrusel.children.length - 1;
  const destino = Math.max(0, Math.min(max, n));
  carrusel.scrollTo({ left: destino * carrusel.clientWidth, behavior: movimientoActivo() ? "smooth" : "auto" });
}

function opcionesHTML(t) {
  const { caso, resp } = t;
  return `<div class="opts${resp && t.recien ? " marcando" : ""}">${ordenDe(t).map((original, pos) => {
    let clase = "";
    if (resp) clase = original === caso.correcta ? "right" : "wrong";
    if (resp && original === resp.elegida) clase += " mine";
    return `<button type="button" class="opt ${clase}" data-k="${pos}" data-original="${original}" ${resp ? "disabled" : ""}>
      <span class="k">${LETRAS[pos]}</span><span>${esc(caso.opciones[original])}</span></button>`;
  }).join("")}</div>`;
}

function fuenteDe(t) {
  const { fuentes } = datosDe.get(t.ruta);
  const id = t.caso.evidencia?.[0]?.fuente;
  const f = fuentes?.[id] || Object.values(fuentes || {})[0];
  if (!f) return "";
  const url = f.doi ? `https://doi.org/${encodeURI(f.doi)}` : /^https:\/\//.test(f.url || "") ? f.url : "";
  return url ? `<a class="boton" href="${esc(url)}" target="_blank" rel="noopener" title="${esc(f.cita || "")}">Fuente</a>` : "";
}

function despuesHTML(t) {
  const { caso } = t;
  const { paquete } = datosDe.get(t.ruta);
  const libre = esLibre(t);
  const indices = ordenDe(t);
  const correcta = caso.opciones[caso.correcta];
  const letra = LETRAS[indices.indexOf(caso.correcta)];
  let veredicto = "";
  if (t.resp?.m === "alt") {
    const ok = t.resp.elegida === caso.correcta;
    veredicto = `<div class="verdict ${ok ? "ok" : "no"}"><span>${ok ? "Correcto" : `Incorrecto<span class="era">Era la ${letra}: ${esc(correcta)}</span>`}</span></div>`;
  } else if (t.resp?.m === "sin") {
    const { ok, casi } = t.resp;
    veredicto = `<div class="verdict ${ok ? "ok" : casi ? "casi" : "no"}">${ok ? "Acertaste" : casi ? "Casi" : "Fallaste"}
      <small>· ${casi ? "cuenta como fallo: vuelve pronto" : "lo marcaste tú"}</small></div>`;
  }
  // «Casi»: el grupo sí, la entidad no. Cuenta como fallo para el repaso: al verla, uno tiende a creer que la tenía.
  const califica = libre && !t.resp ? `<div class="autocalif" role="group" aria-label="¿Acertaste?"><span>¿La tenías?</span>
      <button type="button" class="si" data-a="acerte">Acerté <kbd>1</kbd></button>
      <button type="button" class="casi" data-a="casi" title="En parte (el grupo, no la entidad): cuenta como fallo para el repaso">Casi <kbd>2</kbd></button>
      <button type="button" class="no" data-a="falle">Fallé <kbd>3</kbd></button></div>` : "";
  const contraste = contrasteHTML(t);
  const alternativas = libre ? `<details><summary>Las alternativas eran</summary><ol class="alternativas">${indices.map((o) =>
    `<li class="${o === caso.correcta ? "correcta" : ""}">${esc(caso.opciones[o])}</li>`).join("")}</ol></details>` : "";
  const leyendas = (caso.imagenes || []).map((r) => paquete.imagenes?.[r.ref]).filter((i) => i && i.leyenda_original)
    .map((i) => `<details><summary>Leyenda original · ${esc(i.figura)}</summary><p>${esc(i.leyenda_original)}</p></details>`).join("");
  const anotada = (caso.imagenes || []).some((r) => r.mostrar_en !== "pregunta")
    ? `<p class="src t-anotada">La figura de la respuesta está en «Respuesta», sobre la figura (o deslízala de lado).</p>` : "";
  // Sin alternativas y sin calificar: la respuesta sola y, debajo, «Acerté / Fallé», a la vista sin bajar; la
  // explicación sigue después. Calificado, todo junto como con alternativas.
  const respuesta = `<div class="ans">Respuesta: ${libre ? "" : `${letra}. `}${esc(correcta)}</div>`;
  const explicacion = califica
    ? `<div class="exp t-ans">${respuesta}</div>${califica}${contraste}<div class="exp md">${md(caso.explicacion)}</div>`
    : `${contraste}<div class="exp md">${respuesta}${md(caso.explicacion)}</div>`;
  return `${veredicto}
    ${explicacion}
    ${caso.perla ? `<div class="pearl md"><b>Perla:</b> ${md(caso.perla)}</div>` : ""}
    ${anotada}${alternativas}${leyendas}
    <div class="t-meta"><span class="tema">${esc(caso.tema || "")}</span>${sello(caso, paquete.personas)}</div>
    <div class="t-acciones">
      <button type="button" data-a="compartir">Compartir</button>
      ${fuenteDe(t)}
      <button type="button" class="reportar" data-a="reportar">Reportar un error</button>
    </div>
    <p class="t-sigue" aria-hidden="true">Desliza hacia arriba para el siguiente</p>`;
}

// Un caso que vino a contrastar lo que se confundió (app/scroll-logica.js, regla 7): al responderlo, de dónde viene.
// Antes de responder no se dice nada: delataría la respuesta.
function contrasteHTML(t) {
  if (t.tipoPlan !== "contraste" || !t.de) return "";
  const origen = casoDe.get(t.de);
  if (!origen) return "";
  const aquella = origen.opciones[origen.correcta];
  const esta = t.caso.opciones[t.caso.correcta];
  const visto = tarjetas.some((x) => x.clave === t.de && x.i < t.i);
  return `<div class="t-contraste"><p><b>Para comparar.</b> Hace un rato elegiste «${esc(esta)}» en un caso cuya respuesta
      era «${esc(aquella)}». Aquí sí es «${esc(esta)}»: ¿en qué se diferencian?</p>
    ${visto ? `<button type="button" class="enlace" data-a="ver-origen">Ver aquel caso ↑</button>` : ""}</div>`;
}

function cuerpoHTML(t) {
  const { caso } = t;
  const { paquete } = datosDe.get(t.ruta);
  const libre = esLibre(t);
  const revelado = estaRevelado(t);
  // El segmento, solo si el título del tema no lo dice ya («Cabeza y cuello (RadCases…)»).
  const segmento = SEGMENTOS[t.segmento] || "";
  const repite = L.normalTexto(paquete.titulo).includes(L.normalTexto(segmento));
  return `<div class="t-cabeza"><p class="tema t-origen" title="${esc(paquete.titulo)}">${segmento && !repite ? `${esc(segmento)}<span aria-hidden="true"> · </span>` : ""}${esc(paquete.titulo)}</p>
      ${t.tipoPlan === "vuelve" || t.tipoPlan === "repaso" ? `<span class="badge t-repaso" title="${t.tipoPlan === "vuelve" ? "Lo fallaste hace un rato" : "Le tocaba repaso"}">Repaso</span>` : ""}
      ${revelado ? "" : `<button type="button" class="t-modo" data-a="modo" aria-pressed="${modo === "sin"}"
        title="Sin opciones: piensas la respuesta, la ves y marcas si acertaste. Vale desde este caso, y también en la práctica.">Sin opciones</button>`}
      ${corazonHTML(t.clave)}</div>
    <div class="stem md" id="stem-${t.i}">${md(caso.enunciado)}</div>
    ${modo === "sin" && !libre && !t.resp ? `<p class="src">Esta pregunta necesita ver las opciones.</p>` : ""}
    ${libre ? (revelado ? "" : `<div class="t-libre"><button type="button" class="primary lg" data-a="revelar">Ver respuesta</button>
      <p class="src">Piensa tu respuesta antes de verla. Para verla, toca el botón o el texto del caso.</p></div>`) : opcionesHTML(t)}
    ${revelado ? despuesHTML(t) : ""}`;
}

function pintarCaso(t) {
  t.el.innerHTML = `<div class="t-cuerpo"></div>`;
  pintarFiguras(t);
  t.el.querySelector(".t-cuerpo").innerHTML = cuerpoHTML(t);
  t.el.classList.toggle("respondida", estaRevelado(t));
  t.el.classList.toggle("por-revelar", esLibre(t) && !estaRevelado(t));
  t.el.classList.toggle("sin-figura", !refsDe(t).length);
  if (esFavorito(t.clave)) completarFavorito(t.clave, fichaFavorito(t.caso, datosDe.get(t.ruta).paquete, datosDe.get(t.ruta).imagen));
}

// Después de responder: la figura de la respuesta se agrega y el cuerpo se redibuja. Si el veredicto quedó fuera
// de la vista, el cuerpo baja lo justo para mostrarlo.
function repintarRespuesta(t) {
  if (!t.pintada) return;
  const cuerpo = t.el.querySelector(".t-cuerpo");
  const antes = cuerpo.scrollTop;
  pintarFiguras(t);
  cuerpo.innerHTML = cuerpoHTML(t);
  cuerpo.scrollTop = antes;
  t.el.classList.toggle("respondida", estaRevelado(t));
  t.el.classList.toggle("por-revelar", esLibre(t) && !estaRevelado(t));
  t.el.classList.toggle("sin-figura", !refsDe(t).length);
  requestAnimationFrame(() => {
    const v = cuerpo.querySelector(".verdict") || cuerpo.querySelector(".autocalif") || cuerpo.querySelector(".exp .ans");
    if (!v) return;
    const caja = cuerpo.getBoundingClientRect();
    const r = v.getBoundingClientRect();
    if (r.bottom > caja.bottom - 8) {
      cuerpo.scrollTo({ top: cuerpo.scrollTop + r.bottom - caja.bottom + 48, behavior: movimientoActivo() ? "smooth" : "auto" });
    }
  });
}

// ------------------------------------------------------------------ responder
function registrar(t, respuesta, ok) {
  const avance = leerAvance(t.ruta);   // fresco: otra pestaña (la práctica) pudo escribir
  anotar(avance, { id: t.caso.id }, respuesta, ok);
  const { paquete } = datosDe.get(t.ruta);
  const publicados = paquete.casos.filter((c) => c.estado === "publicado");
  // La hora del resumen es la de la práctica («Seguir donde lo dejaste» en la portada): el scroll no la toca.
  avance.resumen = { ...contar(publicados, avance), titulo: paquete.titulo, t: avance.resumen?.t || 0 };
  guardarAvance(t.ruta, avance);
  avances.set(t.ruta, avance);
  L.anotarResultado(sesion, t.pos, ok ? "bien" : "mal");
  guardarSesion();
  pintarCuenta();
}

function responder(t, original) {
  if (t.resp || !t.caso.opciones[original]) return;
  const ok = original === t.caso.correcta;
  t.resp = { m: "alt", elegida: original };
  registrar(t, { m: "alt", r: huella(t.caso.opciones[original]) }, ok);
  // La opción elegida es la respuesta de otro caso: ese sale unas tarjetas después, para comparar.
  if (!ok && !modoFavoritos && L.programarContraste(sesion, catalogo, t.clave, t.pos, t.caso.opciones[original])) guardarSesion();
  t.recien = true;
  repintarRespuesta(t);
  t.recien = false;
  vibrar(ok ? 15 : [12, 70, 12]);
}

function revelar(t) {
  if (t.resp || t.revelada) return;
  t.revelada = true;
  repintarRespuesta(t);
}

function calificar(t, ok, casi = false) {
  if (t.resp || !t.revelada) return;
  const marca = casi ? { casi: true } : {};
  t.resp = { m: "sin", ok, ...marca };
  registrar(t, { m: "sin", ok, c: huella(t.caso.opciones[t.caso.correcta]), ...marca }, ok);
  repintarRespuesta(t);
}

// «Sin opciones», desde la cabecera del caso: el mismo modo de los ajustes y de la práctica.
function alternarModo(t) {
  modo = modo === "sin" ? "alt" : "sin";
  guardarModo(modo);
  tarjetas.forEach((x) => { if (x.tipo === "caso" && x.pintada && !x.resp) repintarRespuesta(x); });
  t.el.querySelector(".t-modo")?.focus({ preventScroll: true });
  aviso(modo === "sin" ? "Sin opciones: piensas la respuesta y después la ves. También en la práctica."
    : "Con opciones otra vez. También en la práctica.");
}

function irAlOrigen(t) {
  const origen = tarjetas.filter((x) => x.clave === t.de && x.i < t.i).pop();
  if (origen) ir(origen.i);
}

function alternarCorazon(t, boton) {
  const datos = datosDe.get(t.ruta);
  const quedo = alternarFavorito(t.clave, fichaFavorito(t.caso, datos.paquete, datos.imagen));
  if (quedo === null) { aviso("Este navegador no deja guardar favoritos (ventana privada o datos bloqueados).", { malo: true }); return; }
  document.querySelectorAll(`.tarjeta[data-i]`).forEach((el) => {
    const otra = tarjetas[Number(el.dataset.i)];
    if (otra?.clave === t.clave) el.querySelectorAll(".corazon").forEach((b) => pintarCorazon(b, quedo));
  });
  if (boton && quedo) { boton.classList.remove("late"); void boton.offsetWidth; boton.classList.add("late"); }
  vibrar(10);
  pintarNumeroFavoritos();
  if (quedo && !favoritosAvisado) {
    favoritosAvisado = true;
    aviso("Guardado en tus favoritos: están en el ♥ de arriba.");
  }
}

function pintarCorazon(b, si) {
  b.classList.toggle("activo", si);
  b.setAttribute("aria-pressed", String(si));
  b.setAttribute("aria-label", si ? "Quitar de tus favoritos" : "Guardar en tus favoritos");
  b.title = `${si ? "En tus favoritos" : "Guardar en tus favoritos"} (F)`;
}

async function compartir(t) {
  const { paquete } = datosDe.get(t.ruta);
  const url = `${enlaceCompartible("scroll.html")}?caso=${encodeURIComponent(t.clave).replace(/%2F/g, "/").replace(/%3A/g, ":")}`;
  const datos = { title: "Un caso de RadQuiz", text: `¿Cuál es tu diagnóstico? · ${paquete.titulo}`, url };
  if (navigator.share) {
    try { await navigator.share(datos); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    aviso("Enlace copiado: pégalo donde quieras. Abre este caso sin la respuesta.");
  } catch {
    prompt("Copia el enlace del caso:", url);
  }
}

// ------------------------------------------------------------------ pausas, fin y avisos
function corteHTML(t) {
  const r = L.tramo(sesion, t.desde, t.hasta);
  const total = L.tramo(sesion);
  const pct = r.respondidos ? Math.round((100 * r.bien) / r.respondidos) : 0;
  return `<p class="eyebrow">Pausa · ${r.vistos} casos</p>
    <div class="big">${r.bien}<small> / ${r.respondidos}</small></div>
    <p class="lead">${r.respondidos ? `Acertaste el ${pct} %` : "No respondiste ninguno"}${r.saltados ? ` · saltaste ${r.saltados}` : ""}.</p>
    ${r.mal ? `<p class="src">${r.mal === 1 ? "El que fallaste vuelve" : `Los ${r.mal} que fallaste vuelven`} más adelante, y otra vez mañana: así se fija.</p>` : ""}
    ${total.respondidos > r.respondidos ? `<p class="src">En esta sesión: ${total.bien} de ${total.respondidos}.</p>` : ""}
    ${flojasHTML()}
    <div class="row t-pausa-acciones"><a class="boton" href="./">Terminar por hoy</a></div>
    <p class="t-sigue" aria-hidden="true">Desliza hacia arriba para seguir</p>`;
}

// Las áreas en que más falla, con lo respondido en este aparato (app/scroll-logica.js, regla 8): el scroll ya trae más
// casos de ellas, y aquí se dice por qué.
const nombreArea = (clave) => {
  const [seg, area] = clave.split("/");
  return area ? `${SEGMENTOS[seg] || seg} · ${AREAS[seg]?.[area] || area}` : SEGMENTOS[seg] || seg;
};
function flojasHTML() {
  if (modoFavoritos) return "";
  const flojas = L.areasFlojas(L.rendimientoPorArea(catalogo, info));
  if (!flojas.length) return "";
  const partes = flojas.map((f) => `<b>${esc(nombreArea(f.area))}</b> (fallaste ${f.n - f.bien} de ${f.n})`);
  return `<p class="src t-flojas">Te traigo más casos de ${partes.join(" y de ")}: es donde más te cuesta.</p>`;
}

function finHTML() {
  return `<p class="eyebrow">Tus favoritos</p>
    <h2>Viste tus ${secuencia.length} favoritos</h2>
    <p class="lead">Sigue deslizando para repasarlos otra vez.</p>
    <div class="row t-pausa-acciones"><a class="boton" href="scroll.html">Ir al scroll de todos los temas</a></div>
    <p class="t-sigue" aria-hidden="true">Desliza hacia arriba</p>`;
}

function avisoHTML(t) {
  return `<p class="eyebrow">Scroll infinito</p><h2>${esc(t.titulo)}</h2>${t.texto ? `<p class="lead">${t.texto}</p>` : ""}
    <div class="row t-pausa-acciones">${t.acciones || ""}</div>`;
}

// ------------------------------------------------------------------ el siguiente
let casosDesdeCorte = 0;
let desdeCorte = 0;
let inicioVisita = 0;   // la posición de la sesión en que empezó esta visita: lo anterior ya se vio

async function siguienteDelPlan() {
  let sig = L.siguiente(catalogo, sesion, info);
  // Pocos temas con casos nuevos: se espera el que está cargando, o se carga otro, antes de elegir.
  if (!modoFavoritos && L.temasConNuevos(catalogo, sesion, info).size < 2 && (cargando.size || pendientes().length)) {
    await Promise.race([cargando.size ? Promise.all(cargando.values()) : cargarTema(L.elegirTema(pendientes(), estimar)),
      new Promise((r) => setTimeout(r, 4000))]);
    sig = L.siguiente(catalogo, sesion, info);
  }
  while (!sig && (cargando.size || pendientes().length)) {
    await (cargando.size ? Promise.all(cargando.values()) : cargarTema(L.elegirTema(pendientes(), estimar)));
    sig = L.siguiente(catalogo, sesion, info);
  }
  // Sin nada con figura: el filtro es de preguntas de texto (física, gestión). Entran, y se avisa.
  if (!sig && excluidosPorTexto && !textoForzado) {
    textoForzado = true;
    reconstruir();
    aviso("Con este filtro solo hay preguntas sin imagen: las incluyo.");
    sig = L.siguiente(catalogo, sesion, info);
  }
  return sig;
}

async function agregarSiguiente() {
  if (modoFavoritos) return agregarFavorito();
  if (casosDesdeCorte >= L.CADA_CORTE) {
    nuevaTarjeta({ tipo: "corte", desde: desdeCorte, hasta: L.posicionSiguiente(sesion) });
    casosDesdeCorte = 0;
    desdeCorte = L.posicionSiguiente(sesion);
    return true;
  }
  const sig = await siguienteDelPlan();
  if (!sig) return false;
  agregarCaso(sig.entrada.clave, sig.tipo);
  return true;
}

function agregarCaso(clave, tipoPlan, posExistente = null) {
  const { ruta, id } = partirClave(clave);
  const caso = casoDe.get(clave);
  const datos = datosDe.get(ruta);
  const pos = posExistente ?? L.agregar(sesion, clave, tipoPlan);
  const segmento = segmentoDe(caso, datos.paquete);
  const de = L.entradaEn(sesion, pos)?.de || null;   // contraste: el caso fallado del que viene
  const t = nuevaTarjeta({ tipo: "caso", clave, ruta, id, caso, pos, tipoPlan, segmento, de, resp: null });
  casosDesdeCorte += 1;
  guardarSesion();
  return t;
}

// Modo favoritos: la lista en orden, una vuelta tras otra, con una pausa entre vueltas.
async function agregarFavorito() {
  if (!secuencia.length) return false;
  for (let intentos = 0; intentos < secuencia.length; intentos++) {
    if (iFav > 0 && iFav % secuencia.length === 0 && tarjetas[tarjetas.length - 1]?.tipo !== "fin") {
      nuevaTarjeta({ tipo: "fin" });
      return true;
    }
    const clave = secuencia[iFav % secuencia.length];
    iFav += 1;
    const { ruta } = partirClave(clave);
    await cargarTema(ruta);
    if (!casoDe.has(clave) || casoDe.get(clave).estado !== "publicado") continue;   // ya no está publicado
    agregarCaso(clave, "favorito");
    return true;
  }
  return false;
}

// Una sola planificación a la vez. El «finally» va encadenado (siempre corre después, nunca en el mismo paso): si
// se escribiera dentro de la función asíncrona y no hubiera nada que agregar, correría antes de la asignación y
// quedaría guardada para siempre una promesa ya resuelta.
let planificando = null;
let sinMas = false;
async function planear() {
  while (tarjetas.length - 1 - actual < ADELANTE) {
    if (!(await agregarSiguiente())) { sinMas = true; return; }
  }
}
function asegurarAdelante() {
  if (planificando) return planificando;
  sinMas = false;
  planificando = planear().finally(() => {
    planificando = null;
    // Mientras se planeaba, se pudo avanzar otra tarjeta.
    if (!sinMas && tarjetas.length - 1 - actual < ADELANTE) asegurarAdelante();
    else asegurarTemas();
  });
  return planificando;
}

// Al cambiar los filtros, las tarjetas planeadas que todavía no se vieron se descartan y se vuelve a planear (las
// vistas quedan, aunque se haya vuelto atrás).
function replanificar() {
  while (tarjetas.length - 1 > masLejos) {
    const t = tarjetas.pop();
    observador.unobserve(t.el);
    t.el.remove();
    if (t.tipo === "caso") { L.quitarUltimo(sesion); casosDesdeCorte = Math.max(0, casosDesdeCorte - 1); }
    if (t.tipo === "corte") casosDesdeCorte = L.CADA_CORTE;
  }
  asegurarAdelante();
}

// ------------------------------------------------------------------ cuál se está viendo
function ponerActual(i) {
  if (i === actual || !tarjetas[i]) return;
  const previa = tarjetas[actual];
  // Pasar hacia adelante sin responder es saltar: no se anota en el avance y el caso vuelve más tarde.
  if (previa?.tipo === "caso" && i > actual && !previa.resp) L.anotarResultado(sesion, previa.pos, "saltado");
  actual = i;
  actualDesde = performance.now();
  masLejos = Math.max(masLejos, i);
  const t = tarjetas[i];
  if (t.tipo === "corte") pintar(t);   // el resumen, con lo último respondido
  virtualizar();
  pintarCuenta();
  guardarSesion();
  asegurarAdelante();
}

function pintarCuenta() {
  const r = L.tramo(sesion);
  const caja = $("#cuenta");
  caja.hidden = !r.respondidos;
  caja.innerHTML = r.respondidos ? `<b>${r.bien}</b><span>/${r.respondidos}</span>` : "";
  caja.title = r.respondidos ? `En esta sesión acertaste ${r.bien} de ${r.respondidos}` : "";
}

function ir(i) {
  const t = tarjetas[Math.max(0, Math.min(tarjetas.length - 1, i))];
  if (!t) return;
  feed.scrollTo({ top: t.el.offsetTop, behavior: movimientoActivo() ? "smooth" : "auto" });
}

// ------------------------------------------------------------------ toques y teclas
feed.addEventListener("click", (e) => {
  if (vista !== "feed") return;
  if (e.target.closest("[data-a=ajustes]")) return $("#abrir-ajustes").click();
  const credito = e.target.closest(".t-credito:not(.abierto)");
  if (credito) {   // el primer toque abre el crédito entero; los enlaces sirven después
    e.preventDefault();
    credito.classList.add("abierto");
    return;
  }
  const el = e.target.closest(".tarjeta");
  const t = el && tarjetas[Number(el.dataset.i)];
  if (!t || t.tipo !== "caso") return;
  const opcion = e.target.closest("button.opt");
  if (opcion && !opcion.disabled) return responder(t, Number(opcion.dataset.original));
  const boton = e.target.closest("[data-a]");
  // Sin opciones, tocar el texto del caso también muestra la respuesta; no si la tarjeta acaba de llegar (el toque que
  // frena el deslizamiento) ni al seleccionar texto.
  if (!boton && e.target.closest(".stem") && t.i === actual && esLibre(t) && !estaRevelado(t)
    && performance.now() - actualDesde > 500 && !String(getSelection?.() || "")) return revelar(t);
  if (!boton) return;
  const accion = boton.dataset.a;
  if (accion === "favorito") alternarCorazon(t, boton);
  else if (accion === "revelar") revelar(t);
  else if (accion === "acerte") calificar(t, true);
  else if (accion === "casi") calificar(t, false, true);
  else if (accion === "falle") calificar(t, false);
  else if (accion === "modo") alternarModo(t);
  else if (accion === "ver-origen") irAlOrigen(t);
  else if (accion === "figura") irAFigura(t, Number(boton.dataset.n));
  else if (accion === "compartir") compartir(t);
  else if (accion === "reportar") reportar(t.ruta, t.id, boton);
});

document.addEventListener("keydown", (e) => {
  if (vista !== "feed" || $("#ajustes").open || document.querySelector(".ampliar:not([hidden])")) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, select, textarea")) return;
  const t = tarjetas[actual];
  const tecla = e.key.toLowerCase();
  const sobreBoton = e.target.closest("button, a");
  // Espacio y Av/Re Pág primero recorren la explicación, si queda; ↓/J y ↑/K pasan de caso siempre.
  const pagina = tecla === "pagedown" || tecla === "pageup" || (tecla === " " && !sobreBoton);
  const haciaAbajo = tecla === "pagedown" || (tecla === " " && !e.shiftKey);
  const cuerpo = t?.el.querySelector(".t-cuerpo");
  if (pagina && cuerpo) {
    const queda = haciaAbajo ? cuerpo.scrollHeight - cuerpo.clientHeight - cuerpo.scrollTop > 4 : cuerpo.scrollTop > 4;
    if (queda) {
      e.preventDefault();
      cuerpo.scrollBy({ top: (haciaAbajo ? 1 : -1) * cuerpo.clientHeight * 0.85, behavior: movimientoActivo() ? "smooth" : "auto" });
      return;
    }
  }
  if (["arrowdown", "j"].includes(tecla) || (pagina && haciaAbajo)) {
    e.preventDefault();
    ir(actual + 1);
  } else if (["arrowup", "k"].includes(tecla) || pagina) {
    e.preventDefault();
    ir(actual - 1);
  } else if (t?.tipo === "caso") {
    const pos = "abcde".indexOf(tecla);
    if (pos >= 0 && !esLibre(t)) {
      const b = t.el.querySelector(`button.opt[data-k="${pos}"]`);
      if (b && !b.disabled) responder(t, Number(b.dataset.original));
    } else if (tecla === "f") {
      alternarCorazon(t, t.el.querySelector(".corazon"));
    } else if (tecla === "enter" && !sobreBoton && esLibre(t) && !t.revelada) {
      revelar(t);
    } else if (["1", "2", "3"].includes(tecla) && esLibre(t) && t.revelada && !t.resp) {
      calificar(t, tecla === "1", tecla === "2");
    } else if (tecla === "arrowright" || tecla === "arrowleft") {
      const carrusel = t.el.querySelector(".t-carrusel");
      if (carrusel && carrusel.children.length > 1) {
        e.preventDefault();
        irAFigura(t, Math.round(carrusel.scrollLeft / carrusel.clientWidth) + (tecla === "arrowright" ? 1 : -1));
      }
    }
  }
});

// Con ratón, dos flechas a la derecha: la rueda también pasa de caso, pero no todos lo saben.
function flechas() {
  const caja = document.createElement("div");
  caja.className = "feed-flechas";
  caja.innerHTML = `<button type="button" aria-label="Caso anterior (↑)" title="Caso anterior (↑ o K)">↑</button>
    <button type="button" aria-label="Caso siguiente (↓)" title="Caso siguiente (↓ o J)">↓</button>`;
  const [arriba, abajo] = caja.querySelectorAll("button");
  arriba.onclick = () => ir(actual - 1);
  abajo.onclick = () => ir(actual + 1);
  document.querySelector(".scroll").append(caja);
}

// ------------------------------------------------------------------ ajustes
function configurarAjustes() {
  const dialogo = $("#ajustes");
  const seg = $("#aj-segmento");
  const area = $("#aj-area");
  seg.innerHTML = `<option value="">Todos los segmentos</option>${Object.entries(SEGMENTOS)
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}`;
  const pintarAreas = () => {
    const areas = AREAS[seg.value] || {};
    $("#aj-bloque-area").hidden = !Object.keys(areas).length;
    area.innerHTML = `<option value="">Todas las áreas</option>${Object.entries(areas)
      .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}`;
  };
  seg.onchange = () => { pintarAreas(); area.value = ""; };
  const llenar = () => {
    seg.value = criterio.segmento;
    pintarAreas();
    area.value = criterio.area;
    $("#aj-q").value = criterio.q;
    $("#aj-texto").checked = pref.texto;
    $("#aj-verificados").checked = pref.verificados;
    $("#aj-modo").value = modo;
    if (tema && !$("#aj-tema")) {
      $("#form-ajustes .campos").insertAdjacentHTML("beforebegin", `<label class="row"><input type="checkbox" id="aj-tema" checked>
        <span>Solo «${esc(temaPorRuta.get(tema)?.titulo || tema)}»</span></label>`);
    }
    const solo = modoFavoritos;
    dialogo.querySelectorAll(".campos, #aj-q, .casillas").forEach((x) => { x.closest("label, div").hidden = solo; });
    $("#titulo-ajustes").textContent = solo ? "Ajustes" : "Qué casos salen";
  };
  $("#abrir-ajustes").onclick = () => { llenar(); dialogo.showModal(); };
  // Un toque fuera de la hoja la cierra.
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) dialogo.close(); });
  $("#aj-aplicar").onclick = () => {
    const nuevo = { segmento: seg.value, area: area.value, q: $("#aj-q").value.trim().replace(/\s+/g, " ").slice(0, 80) };
    const conTema = tema && $("#aj-tema")?.checked;
    const cambiaPref = $("#aj-texto").checked !== pref.texto || $("#aj-verificados").checked !== pref.verificados;
    pref = { texto: $("#aj-texto").checked, verificados: $("#aj-verificados").checked };
    guardarJSON(PREF, pref);
    const nuevoModo = $("#aj-modo").value === "sin" ? "sin" : "alt";
    const cambiaModo = nuevoModo !== modo;
    modo = nuevoModo;
    guardarModo(modo);
    dialogo.close();
    if (!modoFavoritos) {
      const p = new URLSearchParams(consultaDe(nuevo));
      if (conTema) p.set("tema", tema);
      const destino = p.toString();
      const ahora = [tema ? `tema=${tema}` : "", consultaDe(criterio)].filter(Boolean).join("&");
      if (destino !== new URLSearchParams(ahora).toString()) {
        location.href = `scroll.html${destino ? `?${destino}` : ""}`;
        return;
      }
    }
    if (cambiaPref) {
      textoForzado = false;
      reconstruir();
      replanificar();
    }
    if (cambiaModo) tarjetas.forEach((t) => { if (t.tipo === "caso" && t.pintada && !t.resp) repintarRespuesta(t); });
  };
  $("#aj-reiniciar").onclick = () => {
    if (!confirm("¿Empezar de nuevo? Se olvida qué casos viste en esta sesión del scroll. Tu avance y tus favoritos quedan.")) return;
    noGuardar = true;
    try { localStorage.removeItem(SESION + claveModo); } catch { /* nada */ }
    location.reload();
  };
}

// ------------------------------------------------------------------ arranque del scroll
function vacio(titulo, texto, acciones) {
  nuevaTarjeta({ tipo: "aviso", titulo, texto, acciones });
}

async function iniciarFeed() {
  pintarNumeroFavoritos();
  configurarAjustes();
  flechas();
  activarAmpliacion();
  alCambiarFavoritos(() => {
    pintarNumeroFavoritos();
    tarjetas.forEach((t) => t.pintada && t.el.querySelectorAll(".corazon").forEach((b) => pintarCorazon(b, esFavorito(t.clave))));
  });
  const [lista, ind] = await Promise.all([cargarIndice().catch(() => []), indicesDeCasos().catch(() => ({}))]);
  temas = lista;
  temaPorRuta = new Map(lista.map((t) => [t.ruta, t]));
  indices = indicePorRuta(lista, ind.vivo, ind.estatico);
  $("#nombre-filtro").textContent = nombreFiltro();
  document.title = `${modoFavoritos ? "Tus favoritos" : "Scroll infinito"} · RadQuiz`;

  if (modoFavoritos) {
    secuencia = leerFavoritos().map((f) => f.clave);
    if (!secuencia.length) {
      feed.setAttribute("aria-busy", "false");
      return vacio("Todavía no tienes favoritos", "Toca el corazón de un caso para guardarlo aquí.",
        `<a class="boton primary" href="scroll.html">Ir al scroll</a>`);
    }
    rutasCandidatas = [...new Set(secuencia.map((c) => partirClave(c).ruta))];
  } else if (tema) {
    rutasCandidatas = [tema];
  } else if (hayCriterio(criterio)) {
    rutasCandidatas = temasPara(lista, indices, criterio);
  } else {
    rutasCandidatas = lista.map((t) => t.ruta);
  }

  const guardada = leerSesion();
  if (guardada) sesion = guardada.sesion;
  if (modoFavoritos) {
    const desde = secuencia.indexOf(pedido || guardada?.actual || "");
    if (desde > 0) secuencia = [...secuencia.slice(desde), ...secuencia.slice(0, desde)];
  }
  const primera = !modoFavoritos ? pedido || guardada?.actual || null : null;
  const primeraRuta = primera && partirClave(primera).ruta;

  // Al entrar: el tema del primer caso (si hay) y dos o tres más, en paralelo; se empieza con dos listos.
  if (!modoFavoritos) {
    const iniciales = primeraRuta ? [primeraRuta] : [];
    const meta = (primeraRuta ? 1 : 0) + Math.min(TEMAS_AL_EMPEZAR, rutasCandidatas.filter((r) => r !== primeraRuta).length);
    while (iniciales.length < meta) {
      const r = L.elegirTema(rutasCandidatas.filter((x) => !iniciales.includes(x)), estimar);
      if (!r) break;
      iniciales.push(r);
    }
    const promesas = iniciales.map(cargarTema);
    await primeras(promesas, Math.min(2, promesas.length), ESPERA_INICIAL);
    if (primeraRuta) await promesas[0];
  }

  desdeCorte = inicioVisita = L.posicionSiguiente(sesion);   // la primera pausa resume lo de esta visita
  if (primera) {
    const caso = casoDe.get(primera);
    if (caso && caso.estado === "publicado") {
      // La tarjeta en la que se quedó (al volver) conserva su lugar en la sesión y lo que se respondió.
      const pos = !pedido || pedido === guardada?.actual ? ultimaPosicion(primera) : null;
      const t = agregarCaso(primera, pos === null ? "pedido" : entradaPos(pos)?.tipo || "pedido", pos);
      if (pos !== null) { restaurarRespuesta(t); desdeCorte = pos; }
    } else if (pedido) {
      vacio("Ese caso ya no está publicado", "Quizás el autor lo retiró o lo está corrigiendo. Sigue deslizando para otros casos.");
    }
  }
  history.replaceState(null, "", location.pathname + (() => {
    const p = new URLSearchParams(location.search);
    p.delete("caso");
    p.delete("desde");
    return p.toString() ? `?${p}` : "";
  })());
  actual = 0;
  await asegurarAdelante();
  feed.setAttribute("aria-busy", "false");
  if (!tarjetas.length) {
    const filtrado = hayCriterio(criterio) || tema || pref.verificados;
    vacio(modoFavoritos ? "Tus favoritos no se pudieron cargar" : filtrado ? "Ningún caso coincide con este filtro" : "No se pudieron cargar los casos",
      modoFavoritos ? "Puede que ya no estén publicados, o que no haya conexión." : filtrado ? "Prueba con otro segmento, con menos palabras o sin «Solo verificados»." : "Revisa la conexión y vuelve a intentarlo.",
      modoFavoritos ? `<a class="boton primary" href="scroll.html?ver=favoritos">Tus favoritos</a>`
        : `<button type="button" class="primary" data-a="ajustes">Cambiar el filtro</button><a class="boton" href="./">Portada</a>`);
  }
  actual = -1;
  ponerActual(0);
}

function ultimaPosicion(clave) {
  for (let i = sesion.historial.length - 1; i >= 0; i--) if (sesion.historial[i].c === clave) return sesion.base + i;
  return null;
}
const entradaPos = (pos) => L.entradaEn(sesion, pos);

// Lo respondido en la tarjeta en que se quedó: la sesión dice si acertó; el avance, qué eligió.
function restaurarRespuesta(t) {
  const h = entradaPos(t.pos);
  if (!h || (h.r !== "bien" && h.r !== "mal")) return;
  const r = avanceDe(t.ruta).casos[t.id];
  if (!r) return;
  if (r.m === "sin") t.resp = { m: "sin", ok: r.ok, ...(r.casi ? { casi: true } : {}) };
  else {
    const elegida = t.caso.opciones.findIndex((o) => huella(o) === r.r);
    if (elegida >= 0) t.resp = { m: "alt", elegida };
  }
  if (t.pintada) pintarCaso(t);
}

// ------------------------------------------------------------------ «Tus favoritos»
function estadoFavorito(f, avancesLeidos) {
  if (!avancesLeidos.has(f.ruta)) avancesLeidos.set(f.ruta, leerAvance(f.ruta));
  const r = avancesLeidos.get(f.ruta).casos[f.id];
  if (!r) return null;
  return r.k > 0 ? "bien" : r.k === 0 ? "mal" : "visto";
}

function iniciarVistaFavoritos() {
  document.body.classList.add("vista-favoritos");
  $("#nombre-filtro").textContent = "Tus favoritos";
  $("#abrir-ajustes").title = "Volver al scroll";
  $("#abrir-ajustes").onclick = () => { location.href = "scroll.html"; };
  $("#ir-favoritos").setAttribute("aria-current", "page");
  document.title = "Tus favoritos · RadQuiz";
  feed.className = "favs";
  feed.removeAttribute("role");
  feed.setAttribute("aria-busy", "false");
  feed.setAttribute("aria-label", "Tus favoritos");
  pintarNumeroFavoritos();
  pintarFavoritos();
  alCambiarFavoritos(() => { pintarNumeroFavoritos(); pintarFavoritos(); });
  addEventListener("hashchange", pintarFavoritos);   // un enlace de favoritos abierto con esta página ya abierta
  feed.addEventListener("click", (e) => {
    const quitar = e.target.closest("[data-quitar]");
    if (quitar) {
      const clave = quitar.dataset.quitar;
      const antes = quitarFavorito(clave);
      pintarNumeroFavoritos();
      pintarFavoritos();
      if (antes) aviso("Quitado de tus favoritos.", { accion: { texto: "Deshacer", hacer: () => { restaurarFavorito(clave, antes); pintarNumeroFavoritos(); pintarFavoritos(); } } });
      return;
    }
    if (e.target.closest("#pasar")) pasarFavoritos();
    if (e.target.closest("#importar-si")) {
      const n = importarFavoritos(leerExportados(hashFavoritos()));
      history.replaceState(null, "", location.pathname + location.search);
      pintarNumeroFavoritos();
      pintarFavoritos();
      aviso(n ? `Agregaste ${n === 1 ? "1 favorito" : `${n} favoritos`}.` : "Ya tenías todos esos favoritos.");
    }
    if (e.target.closest("#importar-no")) {
      history.replaceState(null, "", location.pathname + location.search);
      pintarFavoritos();
    }
  });
}

const hashFavoritos = () => (location.hash.startsWith("#f=") ? decodeURIComponent(location.hash.slice(3)) : "");

function pintarFavoritos() {
  const lista = leerFavoritos();
  const recibidos = leerExportados(hashFavoritos());
  const nuevos = recibidos.filter((c) => !lista.some((f) => f.clave === c));
  const importar = recibidos.length ? `<section class="panel favs-importar" aria-live="polite">
      <p><b>${recibidos.length === 1 ? "Recibiste 1 favorito" : `Recibiste ${recibidos.length} favoritos`}</b> de otro aparato${nuevos.length < recibidos.length ? ` (${nuevos.length} nuevos)` : ""}.</p>
      <div class="row"><button type="button" class="primary" id="importar-si">${nuevos.length ? "Agregarlos" : "Listo"}</button>
      <button type="button" id="importar-no">Ahora no</button></div></section>` : "";
  const leidos = new Map();
  const fichas = lista.map((f) => {
    const estado = estadoFavorito(f, leidos);
    const etiqueta = { bien: "La acertaste la última vez", mal: "La fallaste la última vez", visto: "Ya la respondiste" }[estado] || "";
    const miniatura = f.drive ? miniaturaDrive(f.drive) : f.src || "";
    const figura = miniatura
      ? `<img src="${esc(miniatura)}" alt="" loading="lazy" decoding="async">`
      : `<span class="fav-texto">${esc(f.texto || "Caso guardado desde otro aparato")}</span>`;
    return `<li class="fav">
      <a class="fav-abrir" href="scroll.html?favoritos=1&amp;desde=${esc(f.clave)}" aria-label="Abrir: ${esc(f.titulo || "caso guardado")}">
        <span class="fav-figura">${figura}${estado ? `<span class="fav-estado ${estado}" title="${etiqueta}" aria-label="${etiqueta}"></span>` : ""}</span>
        <span class="fav-pie"><span class="fav-titulo">${esc(f.titulo || "Caso guardado")}</span>
          ${estado && f.tema ? `<span class="fav-sub">${esc(f.tema)}</span>` : ""}</span></a>
      <button type="button" class="corazon activo" data-quitar="${esc(f.clave)}" aria-pressed="true" aria-label="Quitar de tus favoritos" title="Quitar de tus favoritos">${CORAZON}</button>
    </li>`;
  }).join("");
  feed.innerHTML = `<div class="favs-cabeza">
      <div><h1>Tus favoritos</h1><p class="src">${lista.length === 1 ? "1 caso" : `${lista.length} casos`} · se guardan solo en este aparato</p></div>
      ${lista.length ? `<div class="row"><a class="boton primary" href="scroll.html?favoritos=1">Repasar en scroll</a>
        <button type="button" id="pasar">Pasar a otro aparato</button></div>` : ""}
    </div>
    ${importar}
    <div id="pasar-caja"></div>
    ${lista.length ? `<ul class="favs-grilla">${fichas}</ul>`
      : `<section class="panel favs-vacio"><p class="lead">Toca el corazón de un caso, en el scroll o en la práctica, para guardarlo aquí.</p>
        <div class="row"><a class="boton primary" href="scroll.html">Ir al scroll</a></div></section>`}`;
}

function pasarFavoritos() {
  const caja = $("#pasar-caja");
  if (caja.innerHTML) { caja.innerHTML = ""; return; }
  const url = `${enlaceCompartible("scroll.html")}?ver=favoritos#f=${encodeURIComponent(exportarFavoritos()).replace(/%2F/g, "/").replace(/%3A/g, ":").replace(/%7E/gi, "~")}`;
  let qr = "";
  if (new TextEncoder().encode(url).length <= MAX_QR) {
    try { qr = `<img class="favs-qr" src="${qrDataURI(url, { lado: 220 })}" alt="QR con tus favoritos" width="220" height="220">`; } catch { qr = ""; }
  }
  caja.innerHTML = `<section class="panel favs-pasar">
    <p>Abre este enlace en el otro aparato (mándatelo por WhatsApp o por correo)${qr ? " o escanea el QR" : ""}: tus favoritos se agregan a los que tenga.</p>
    ${qr}
    <div class="row"><input type="text" readonly value="${esc(url)}" aria-label="Enlace con tus favoritos">
      <button type="button" class="primary" id="pasar-copiar">${navigator.share ? "Compartir" : "Copiar"}</button></div>
    ${qr ? "" : `<p class="src">Son demasiados para un QR: usa el enlace.</p>`}
  </section>`;
  $("#pasar-copiar").onclick = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Mis favoritos de RadQuiz", url }); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); aviso("Enlace copiado."); } catch { caja.querySelector("input").select(); }
  };
}

// ------------------------------------------------------------------
if (vista === "favoritos") iniciarVistaFavoritos();
else iniciarFeed();

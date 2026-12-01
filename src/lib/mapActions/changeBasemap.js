import { BASEMAP_TITLES, findBasemapMatches, getBasemapById } from "./basemapCatalog.js";

function applyBasemap(view, id) {
  const basemap = getBasemapById(id);
  view.map.basemap = basemap;
  return `He cambiado el mapa base a <b>${basemap.title}</b>.`;
}

export async function changeBasemap(view, { basemap }) {
  const matches = findBasemapMatches(basemap);

  if (matches.length === 0) {
    const items = BASEMAP_TITLES.map((title) => `<li>${title}</li>`).join("");
    return `No he reconocido ese mapa base. Puedes elegir entre:<ul>${items}</ul>`;
  }

  if (matches.length === 1) {
    return applyBasemap(view, matches[0].id);
  }

  // Varios mapas base encajan (p.ej. "satélite" → PNOA o Esri): se pregunta
  // al usuario con botones en vez de elegir uno por él.
  return {
    needsInput: true,
    question: "Hay varios mapas base que encajan. ¿Cuál quieres?",
    options: matches.map((entry) => ({ id: entry.id, title: entry.title })),
    resume: async (id) => applyBasemap(view, id)
  };
}

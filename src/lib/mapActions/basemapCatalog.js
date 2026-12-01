import Basemap from "@arcgis/core/Basemap";
import WMTSLayer from "@arcgis/core/layers/WMTSLayer";

// Catálogo único de mapas base: lo usan a la vez la galería del mapa
// (useMapWidgets.js), la respuesta "¿qué mapas base hay?" (explainCapabilities.js),
// el cambio por chat (changeBasemap.js) y el prompt del router (llmClient.js).
// Así la galería y el chat no pueden desincronizarse.
//
// Los servicios del IGN son WMTS en modo KVP. No se fija tileMatrixSetId:
// el SDK elige el que encaja con la referencia espacial de la vista.

const IGN_ATTRIBUTION = "© Instituto Geográfico Nacional de España";

// Miniatura para la galería: una tesela real del propio servicio (zoom 6,
// centro-sur peninsular) en vez de una imagen alojada aparte.
function ignThumbnail(serviceUrl, layerId, format) {
  return (
    `${serviceUrl}?service=WMTS&request=GetTile&version=1.0.0&layer=${layerId}` +
    `&style=default&format=${format}&tilematrixset=GoogleMapsCompatible&tilematrix=6&tilerow=24&tilecol=31`
  );
}

function ignLayer(serviceUrl, layerId) {
  return new WMTSLayer({
    url: serviceUrl,
    serviceMode: "KVP",
    activeLayer: { id: layerId },
    copyright: IGN_ATTRIBUTION
  });
}

// Basemap.fromId trae su propio título en inglés; se pisa con el del catálogo.
function esriBasemap(esriId, entry) {
  const basemap = Basemap.fromId(esriId);
  basemap.id = entry.id;
  basemap.title = entry.title;
  return basemap;
}

// "aliases": formas en que el usuario puede referirse al mapa base por chat.
// Se comparan sin tildes ni mayúsculas. Que un alias se repita entre varias
// entradas (p.ej. "satelite") es intencionado: changeBasemap pregunta cuál.
const CATALOG = [
  {
    id: "ign-base",
    title: "IGN Base",
    aliases: ["ign", "base ign", "mapa ign", "callejero ign"],
    create: (entry) =>
      new Basemap({
        id: entry.id,
        title: entry.title,
        thumbnailUrl: ignThumbnail("https://www.ign.es/wmts/ign-base", "IGNBaseTodo", "image/png"),
        baseLayers: [ignLayer("https://www.ign.es/wmts/ign-base", "IGNBaseTodo")]
      })
  },
  {
    id: "ign-pnoa",
    title: "Ortofoto PNOA",
    aliases: ["pnoa", "ortofoto", "ortoimagen", "satelite", "foto aerea", "imagen aerea"],
    create: (entry) =>
      new Basemap({
        id: entry.id,
        title: entry.title,
        thumbnailUrl: ignThumbnail("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage", "image/jpeg"),
        baseLayers: [ignLayer("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage")]
      })
  },
  {
    id: "ign-pnoa-labels",
    title: "Ortofoto PNOA con etiquetas",
    aliases: ["hibrido", "pnoa con etiquetas", "ortofoto con etiquetas", "ortofoto con nombres"],
    create: (entry) =>
      new Basemap({
        id: entry.id,
        title: entry.title,
        thumbnailUrl: ignThumbnail("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage", "image/jpeg"),
        baseLayers: [ignLayer("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage")],
        referenceLayers: [ignLayer("https://www.ign.es/wmts/ign-base", "IGNBaseOrto")]
      })
  },
  {
    id: "ign-mtn",
    title: "Mapa Topográfico Nacional (MTN)",
    aliases: ["mtn", "topografico", "mapa topografico nacional", "raster ign"],
    create: (entry) =>
      new Basemap({
        id: entry.id,
        title: entry.title,
        thumbnailUrl: ignThumbnail("https://www.ign.es/wmts/mapa-raster", "MTN", "image/jpeg"),
        baseLayers: [ignLayer("https://www.ign.es/wmts/mapa-raster", "MTN")]
      })
  },
  {
    id: "esri-satellite",
    title: "Satélite (Esri)",
    aliases: ["satelite", "imagen", "satellite"],
    create: (entry) => esriBasemap("satellite", entry)
  },
  {
    id: "esri-hybrid",
    title: "Híbrido (Esri)",
    aliases: ["hibrido", "hybrid"],
    create: (entry) => esriBasemap("hybrid", entry)
  },
  {
    id: "esri-topo",
    title: "Topográfico (Esri)",
    aliases: ["topografico", "topo"],
    create: (entry) => esriBasemap("topo-vector", entry)
  },
  {
    id: "esri-streets",
    title: "Calles (Esri)",
    aliases: ["calles", "callejero", "streets"],
    create: (entry) => esriBasemap("streets-vector", entry)
  },
  {
    id: "esri-light-gray",
    title: "Gris claro (Esri)",
    aliases: ["gris", "gris claro", "claro", "light"],
    create: (entry) => esriBasemap("gray-vector", entry)
  },
  {
    id: "esri-dark-gray",
    title: "Gris oscuro (Esri)",
    aliases: ["oscuro", "gris oscuro", "dark"],
    create: (entry) => esriBasemap("dark-gray-vector", entry)
  },
  {
    id: "osm",
    title: "OpenStreetMap",
    aliases: ["osm", "open street map"],
    create: (entry) => esriBasemap("osm", entry)
  }
];

export const BASEMAP_TITLES = CATALOG.map((entry) => entry.title);

// Instancias compartidas, creadas una sola vez: la galería solo marca como
// activo un mapa base si view.map.basemap es la MISMA instancia que tiene
// en su lista, así que el chat tiene que asignar estas y no crear otras.
let basemapsById = null;

function getBasemapsById() {
  if (!basemapsById) {
    basemapsById = new Map(CATALOG.map((entry) => [entry.id, entry.create(entry)]));
  }
  return basemapsById;
}

export function getBasemaps() {
  return [...getBasemapsById().values()];
}

export function getBasemapById(id) {
  return getBasemapsById().get(id) || null;
}

const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

// Devuelve las entradas del catálogo que encajan con el texto que pidió el
// usuario, por niveles de precisión: título exacto > alias exacto > contiene.
// Se devuelve el primer nivel que tenga algún resultado, así "Ortofoto PNOA"
// no se confunde con "Ortofoto PNOA con etiquetas".
export function findBasemapMatches(hint) {
  const query = normalize(hint || "");
  if (!query) return [];

  const exactTitle = CATALOG.filter((entry) => normalize(entry.title) === query);
  if (exactTitle.length) return exactTitle;

  const exactAlias = CATALOG.filter((entry) => entry.aliases.some((alias) => normalize(alias) === query));
  if (exactAlias.length) return exactAlias;

  return CATALOG.filter((entry) =>
    [entry.title, ...entry.aliases].some((term) => {
      const normalizedTerm = normalize(term);
      return normalizedTerm.length >= 3 && (query.includes(normalizedTerm) || normalizedTerm.includes(query));
    })
  );
}

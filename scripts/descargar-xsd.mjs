// E1. Descarga los esquemas oficiales (XSD) del CFDI 4.0 y sus complementos desde el sitio del SAT
// y los deja en esquemas/cfdi/, con los schemaLocation apuntando a los archivos locales
// (la validación corre sin red). También genera cfdi40-completo.xsd, que importa todo.
// Uso: node scripts/descargar-xsd.mjs
// Córrelo cuando el SAT publique catálogos nuevos (claves de producto, códigos postales, etc.).
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://www.sat.gob.mx/sitio_internet/cfd/";
const DESTINO = new URL("../esquemas/cfdi/", import.meta.url);

// Ruta en el sitio del SAT de cada esquema. El nombre local es el último tramo.
const ESQUEMAS = [
  "4/cfdv40.xsd",
  "catalogos/catCFDI.xsd",
  "tipoDatos/tdCFDI/tdCFDI.xsd",
  "TimbreFiscalDigital/TimbreFiscalDigitalv11.xsd",
  "Pagos/Pagos20.xsd",
  "catalogos/Pagos/catPagos.xsd",
  "nomina/nomina12.xsd",
  "catalogos/Nomina/catNomina.xsd",
  "implocal/implocal.xsd",
  "donat/donat11.xsd",
  "leyendasFiscales/leyendasFisc.xsd",
  "ine/ine11.xsd",
  "iedu/iedu.xsd",
  "ComercioExterior20/ComercioExterior20.xsd",
  "catalogos/ComExt/catComExt.xsd",
  "CartaPorte/CartaPorte31.xsd",
  "catalogos/CartaPorte/catCartaPorte.xsd",
  "EstadoDeCuentaCombustible/ecc12.xsd",
  "catalogos/Combustible/catCombustible.xsd",
];
const local = (ruta) => ruta.split("/").pop();

mkdirSync(DESTINO, { recursive: true });
const importables = [];
for (const ruta of ESQUEMAS) {
  const respuesta = await fetch(BASE + ruta);
  if (!respuesta.ok) throw new Error(`No se pudo descargar ${ruta}: HTTP ${respuesta.status}`);
  let texto = await respuesta.text();
  if (!texto.includes("<xs:schema")) throw new Error(`${ruta} no parece un esquema XSD`);
  // Los import apuntan al sitio del SAT: se cambian por el archivo local de al lado.
  texto = texto.replace(/schemaLocation="http:\/\/www\.sat\.gob\.mx\/sitio_internet\/cfd\/([^"]+)"/g, (todo, destino) => {
    if (!ESQUEMAS.includes(destino)) throw new Error(`${ruta} importa ${destino}, que no está en la lista de ESQUEMAS`);
    return `schemaLocation="${local(destino)}"`;
  });
  writeFileSync(new URL(local(ruta), DESTINO), texto);
  const espacio = /targetNamespace="([^"]+)"/.exec(texto)?.[1];
  if (!espacio) throw new Error(`${ruta} no declara targetNamespace`);
  importables.push({ espacio, archivo: local(ruta) });
  console.log(`${local(ruta)}: ${texto.length} caracteres`);
}

// Esquema raíz: el nodo Complemento acepta cualquier elemento, pero exige que esté declarado.
// Importar aquí cada complemento es lo que permite validarlos junto con el comprobante.
const completo = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generado por scripts/descargar-xsd.mjs. No editar a mano. -->
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="urn:gestor-cfdi:cfdi40-completo" elementFormDefault="qualified">
${importables.map((i) => `  <xs:import namespace="${i.espacio}" schemaLocation="${i.archivo}"/>`).join("\n")}
</xs:schema>
`;
writeFileSync(new URL("cfdi40-completo.xsd", DESTINO), completo);
console.log(`Listo: ${importables.length} esquemas en esquemas/cfdi/`);

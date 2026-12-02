// Pasos del envío por enlace, tal como los ve el cliente: el primero es escribir la contraseña;
// los otros tres los lleva el subidor de archivos (src/components/SubidorXml.tsx).
export const PASO_CONTRASENA = { id: "contrasena", titulo: "Contraseña" };

export const PASOS_ENVIO = [
  PASO_CONTRASENA,
  { id: "elegir", titulo: "Elegir archivos" },
  { id: "revisar", titulo: "Revisar la lista" },
  { id: "resultado", titulo: "Resultado" },
];

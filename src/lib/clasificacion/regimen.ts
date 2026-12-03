// Régimen fiscal del cliente (CL-14), con los códigos del catálogo c_RegimenFiscal del SAT. Criterio por validar con un
// contador: solo cambian las cifras en los regímenes sin deducciones de la actividad.
export const REGIMENES: Record<string, { nombre: string; efecto: string }> = {
  "601": { nombre: "General de Ley Personas Morales", efecto: "Sin cambios." },
  "603": { nombre: "Personas Morales con Fines no Lucrativos", efecto: "Sin cambios; revisar con el contador." },
  "605": { nombre: "Sueldos y Salarios", efecto: "Sus gastos no son deducciones de una actividad: cuentan como 0 %." },
  "606": { nombre: "Arrendamiento", efecto: "Sin cambios; la deducción opcional del 35 % no se calcula." },
  "612": { nombre: "Personas Físicas con Actividades Empresariales y Profesionales", efecto: "Sin cambios." },
  "616": { nombre: "Sin obligaciones fiscales", efecto: "Sus gastos cuentan como 0 %." },
  "621": { nombre: "Incorporación Fiscal", efecto: "Sin cambios; revisar con el contador." },
  "625": { nombre: "Actividades empresariales por Plataformas Tecnológicas", efecto: "Sin cambios; revisar con el contador." },
  "626": { nombre: "Simplificado de Confianza (RESICO)", efecto: "Sin cambios en las cifras: sirven para el IVA. En personas físicas los gastos no disminuyen el ISR." },
};

export const sinDeducciones = (regimen?: string | null): boolean => regimen === "605" || regimen === "616";

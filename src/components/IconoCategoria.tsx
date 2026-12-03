import {
  IconoAjustes, IconoBolsa, IconoCarpeta, IconoCasa, IconoComputadora, IconoDocumento, IconoEscudo, IconoEtiqueta, IconoMaletin,
  IconoMegafono, IconoMoneda, IconoPaquete, IconoRayo, IconoSurtidor, IconoUsuarios, type PropsIcono,
} from "@/components/Iconos";

// Un ícono por categoría, para reconocerla de un vistazo. Se elige por palabras del nombre, así que también sirve
// para las categorías que el despacho crea: las que no se reconocen llevan la etiqueta genérica.
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const POR_PALABRA: [RegExp, (p: PropsIcono) => React.ReactElement][] = [
  [/combustible|viatico|transporte|gasolina/, IconoSurtidor],
  [/venta/, IconoBolsa],
  [/servicios prestados|otros ingresos/, IconoDocumento],
  [/compra|insumo|mercancia/, IconoPaquete],
  [/oficina|papeleria/, IconoCarpeta],
  [/mantenimiento|reparacion/, IconoAjustes],
  [/luz|agua|internet|telefono|servicios \(/, IconoRayo],
  [/renta/, IconoCasa],
  [/honorario|profesional/, IconoMaletin],
  [/comision|bancari/, IconoMoneda],
  [/seguro/, IconoEscudo],
  [/publicidad|marketing/, IconoMegafono],
  [/computo|software|equipo/, IconoComputadora],
  [/sueldo|salario|nomina/, IconoUsuarios],
];

export function IconoCategoria({ nombre, size = 18, className }: { nombre: string } & PropsIcono) {
  const n = sinAcentos(nombre);
  const Icono = POR_PALABRA.find(([r]) => r.test(n))?.[1] ?? IconoEtiqueta;
  return <Icono size={size} className={className} />;
}

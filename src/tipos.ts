// Forma de los datos de la app (lo que se guarda en Firebase y lo que se maneja en pantalla).
// Si se agrega un campo nuevo a un dato guardado, se agrega aquí primero.

// ---------- Programación (config/semana) ----------
export interface Rol {
    rol: string;
    icono: string;
    personas: string[];          // nombre por día (3 días)
    ids?: string[];              // id del miembro por día ('' = sin asignar o nombre suelto)
}
export interface Nota { conIcono: boolean; texto: string }
export interface Evento {
    id: string;
    titulo: string;
    fecha: string;               // 'YYYY-MM-DD'
    hora: string;                // 'HH:MM' (hora de Colombia)
    descripcion?: string;
}
export interface Semana {
    titulo: string;
    dias: string[];
    roles: Rol[];
    notas: Nota[];
    eventos?: Evento[];
    anterior?: { titulo: string; dias: string[]; roles: Pick<Rol, 'rol' | 'personas' | 'ids'>[] };   // semana reemplazada
}

// ---------- Equipo (config/equipo) ----------
export interface Miembro {
    id: string;
    nombre: string;
    activo: boolean;
    skills: string[];            // roles que sabe hacer
    dias?: string[];             // días de servicio que puede ('martes' | 'jueves' | 'domingo'); sin dato = todos
    cumple?: string;             // 'MM-DD'
}
export interface Equipo { miembros: Miembro[]; problemas?: Problema[] }
export interface Problema { id?: string; problema: string; causas: string; revisar: string }

// ---------- Inventario (config/inventario) ----------
export type EstadoEquipo = 'bueno' | 'novedad' | 'malo';
export interface EquipoInv {
    id: string;
    codigo?: string;
    nombre: string;
    categoria?: string;
    marca?: string;
    referencia?: string;
    serie?: string;
    ubicacion?: string;
    cantidad?: number;
    fechaIngreso?: string;       // 'YYYY-MM-DD'
    estado?: EstadoEquipo;
    enUso?: boolean;
    observaciones?: string;
}
export interface ReporteInv {
    id: string;
    equipoId: string;
    autor: string;
    texto: string;
    fecha: number;               // milisegundos
    estado: 'abierto' | 'resuelto';
    resuelto?: number;
    nota?: string;
}
export interface Inventario { equipos: EquipoInv[]; reportes: ReporteInv[] }

// ---------- Aportes (colección aportes) ----------
export interface MesAporte { p: number; t: number }   // pagado y tarifa con la que se completó
export interface Hermano { id: string; nombre: string; inicio: number; meses: MesAporte[]; saldo: number }
export interface Aplicacion { m: number; pPrev: number; tPrev: number }
export interface Abono {
    id: string;
    tipo: 'abono' | 'saldo';
    n?: number;                  // número consecutivo del comprobante
    hid: string;
    nombre: string;
    fecha: string;               // ISO
    monto: number;
    recibio?: string;
    antes?: number;
    despues?: number;
    cubiertos?: number[];
    aplic?: Aplicacion[];
    saldoAntes?: number;
    saldoDespues?: number;
    totalDespues?: number;
    meses?: number;              // tipo 'saldo': meses cubiertos con el saldo del año anterior
    anulado: boolean;
    anuladoFecha?: string;
}
// Gasto o compra del equipo (pagado con el dinero de los aportes)
export type TipoGasto = 'equipo' | 'servicio';
export interface Gasto {
    id: string;
    n: number;                   // número consecutivo del gasto (G-0001)
    tipo: TipoGasto;
    descripcion: string;         // qué se compró o pagó
    monto: number;
    fecha: string;               // 'YYYY-MM-DD' (día de la compra)
    pagadoPor: string;           // quién pagó (de la lista de quienes reciben abonos)
    proveedor?: string;          // dónde se compró / quién prestó el servicio
    nota?: string;
    equipoId?: string;           // equipo creado en el inventario con esta compra
    equipoCodigo?: string;
    registrado: string;          // ISO: cuándo se registró en la app
    anulado: boolean;
    anuladoFecha?: string;
}
export interface AnioAportes { anio: number; hermanos: Hermano[]; abonos: Abono[]; gastos?: Gasto[] }
export interface CfgAportes { tarifa: number; receptores: string[]; consecutivo: number; consecutivoGasto?: number }

// ---------- Otros ----------
export interface CumpleDelDia { id: string; nombre: string; fecha: string }   // fecha 'YYYY-MM-DD'
export interface EventoVisible extends Evento { t: number }                    // con su inicio en milisegundos

// ---------- Peticiones del culto (compartidas en vivo; contenido privado vía /api/peticiones) ----------
export type SeccionPeticion = 'saludos' | 'peticiones' | 'anuncios';
export interface RenglonPeticion { id: string; texto: string }
export interface Peticiones { version: number; actualizado: number; saludos: RenglonPeticion[]; peticiones: RenglonPeticion[]; anuncios: RenglonPeticion[] }

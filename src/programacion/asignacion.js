// ---- Asignación automática ----
// Reglas obligatorias: activo, con la habilidad del rol, disponible ese día, una sola vez por día y máximo 2 días por semana.
// Regla preferente: quien sirvió 2 o más días la semana anterior, idealmente no repite 2 días esta semana.
// Además se reparte de forma pareja. Se prueban muchas combinaciones al azar y se queda la mejor.
// slots: [{ d }] · candidatos[i]: ids posibles para el slot i · previo: { id: días servidos la semana anterior }
export function calcularAsignacion(slots, candidatos, previo, intentos = 600, rnd = Math.random) {
    const MAX_DIAS = 2;
    const nD = Math.max(0, ...slots.map(x => x.d)) + 1;
    let mejor = null;
    for (let it = 0; it < intentos; it++) {
        const orden = slots.map((_, i) => i).sort((a, b) => (candidatos[a].length - candidatos[b].length) || (rnd() - 0.5));
        const sel = slots.map(() => '');
        const usados = Array.from({ length: nD }, () => new Set());
        const cuenta = {};
        for (const i of orden) {
            const d = slots[i].d;
            const ops = candidatos[i].filter(id => !usados[d].has(id) && (cuenta[id] || 0) < MAX_DIAS);
            if (!ops.length) continue;
            let elegido = '', menor = Infinity;
            for (const id of ops) {
                const c = cuenta[id] || 0, p = previo[id] || 0;
                const costo = c * 10 + (p >= 2 && c >= 1 ? 40 : 0) + p * 3 + rnd() * 8;
                if (costo < menor) { menor = costo; elegido = id; }
            }
            sel[i] = elegido; usados[d].add(elegido); cuenta[elegido] = (cuenta[elegido] || 0) + 1;
        }
        const vacios = sel.filter(x => !x).length;
        const excepciones = Object.keys(cuenta).filter(id => cuenta[id] >= 2 && (previo[id] || 0) >= 2);
        const puntaje = vacios * 1000 + excepciones.length * 100
            + Object.values(cuenta).reduce((t, c) => t + c * c, 0) * 5
            + Object.keys(cuenta).reduce((t, id) => t + cuenta[id] * (previo[id] || 0), 0);
        if (!mejor || puntaje < mejor.puntaje) mejor = { sel, puntaje, vacios, excepciones, cuenta };
    }
    return mejor || { sel: [], vacios: 0, excepciones: [], cuenta: {}, puntaje: 0 };
}
// Días servidos por cada miembro en una semana guardada ({ id: número de días })
export function diasServidos(semana, miembros) {
    const porDia = {};
    ((semana && semana.roles) || []).forEach(r => (r.personas || []).forEach((nombre, d) => {
        let id = r.ids && r.ids[d];
        if (!id && String(nombre || '').trim()) { const m = miembros.find(x => x.nombre.trim().toLowerCase() === String(nombre).trim().toLowerCase()); id = m && m.id; }
        if (id) (porDia[id] = porDia[id] || new Set()).add(d);
    }));
    return Object.fromEntries(Object.entries(porDia).map(([id, set]) => [id, set.size]));
}

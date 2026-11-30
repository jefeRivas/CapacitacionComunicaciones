// Explicación para el usuario cuando no llegan los datos de Firebase.
export function dbDiagnostico(code: string | null | undefined): string {

    if (location.protocol === 'file:') return 'Estás abriendo el archivo directamente desde el dispositivo. Para conectarse a Firebase, la página debe abrirse desde su dirección web (https), por ejemplo desde tu hosting.';
    if (code === 'permission-denied') return 'Firebase rechazó la lectura. En Firestore → Reglas, la ruta config debe tener «allow read: if true» y las reglas deben estar publicadas.';
    return 'No hay conexión con Firebase. Revisa tu internet, desactiva bloqueadores de anuncios para este sitio y confirma que abres la página desde su dirección https (no desde una vista previa ni un archivo local).';
}

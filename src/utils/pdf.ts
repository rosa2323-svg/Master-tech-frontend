import { mensajeError } from '../api/client'

/**
 * Abre un PDF en una pestaña nueva (visor del navegador) en vez de descargarlo.
 * La pestaña se abre ANTES de pedir el PDF, dentro del clic, para que el navegador
 * no la bloquee como ventana emergente.
 * Devuelve un mensaje de error para mostrar al usuario, o null si todo salió bien.
 */
export async function abrirPdfEnPestana(titulo: string, obtener: () => Promise<Blob>): Promise<string | null> {
    const ventana = window.open('', '_blank')
    if (!ventana) return 'El navegador bloqueó la ventana emergente. Permítela para ver el documento.'

    ventana.document.title = titulo
    ventana.document.body.style.cssText = 'font-family:sans-serif;padding:24px;color:#212529'
    ventana.document.body.textContent = 'Generando documento…'

    try {
        const pdf = await obtener()
        const url = URL.createObjectURL(pdf)
        ventana.location.replace(url)
        setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000)
        return null
    } catch (e) {
        ventana.close()
        return mensajeError(e, 'No se pudo generar el documento PDF.')
    }
}
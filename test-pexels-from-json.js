/**
 * ============================================
 * Archivo: test-pexels-from-json.js
 * Ubicación: /test-pexels-from-json.js (raíz)
 * Propósito: Probar descarga de videos desde resultado.json
 * Uso: node test-pexels-from-json.js
 * ============================================
 */
const path = require('path');
const PexelsClient = require('./src/services/PexelsClient');
const { logger } = require('./src/utils/helpers');
const resultado = require('./resultado.json');

(async function testPexels() {
    const client = new PexelsClient();

    try {
        logger.info("=== Test: Descargar Videos desde JSON ===\n");

        // Mostrar info del script
        logger.info(`📝 Título: ${resultado.respuesta.titulo}`);
        logger.info(`🎬 Videos a descargar: ${1 + resultado.respuesta.secciones.length + 1}`);
        logger.info(`   - Hook: ${resultado.respuesta.hook.keyword_visual}`);
        resultado.respuesta.secciones.forEach((s, i) => {
            logger.info(`   - Sección ${i + 1}: ${s.keyword_visual}`);
        });
        logger.info(`   - CTA: ${resultado.respuesta.cta.keyword_visual}\n`);

        // Descargar videos
        const videos = await client.downloadVideosFromScript(resultado.respuesta);

        logger.success(`\n✅ ¡Videos descargados exitosamente!`);
        logger.info(`📂 Ubicación: ./output/temp/video-clips/`);
        logger.info(`\nVideos descargados:`);
        videos.forEach((v, i) => {
            logger.info(`${i + 1}. ${v.section} - ${v.duration}s - ${path.basename(v.path)}`);
        });

    } catch (err) {
        logger.error(`❌ Error: ${err.message}`);
        process.exit(1);
    }
})();

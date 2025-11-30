/**
 * ============================================
 * Archivo: test-audio-from-json.js
 * Ubicación: /test-audio-from-json.js (raíz)
 * Propósito: Probar generación de audio desde resultado.json
 * Uso: node test-audio-from-json.js
 * ============================================
 */

const AudioGenerator = require('./src/services/AudioGenerator');
const { logger } = require('./src/utils/helpers');
const resultado = require('./resultado.json');

(async function testAudio() {
    const generator = new AudioGenerator();

    try {
        logger.info("=== Test: Generar Audio desde JSON ===\n");

        // Mostrar info del script
        logger.info(`📝 Título: ${resultado.respuesta.titulo}`);
        logger.info(`⏱️ Duración esperada: ${resultado.respuesta.duracion_total}s\n`);

        // Generar audio (ahora retorna objeto)
        const result = await generator.generateFromScript(resultado.respuesta);

        logger.success(`\n✅ ¡Audio generado exitosamente!`);
        logger.info(`📂 Audio: ${result.audioPath}`);

        if (result.timestamps) {
            logger.info(`🎤 Timestamps: ${result.timestamps.word_count} palabras, ${result.timestamps.duration.toFixed(2)}s`);
            logger.info(`📊 Fuente: ${result.timestamps.source}`);
        } else {
            logger.warn(`⚠️ No se generaron timestamps`);
        }

        logger.info(`\n🎧 Reproduce el archivo para escucharlo.`);

    } catch (err) {
        logger.error(`❌ Error: ${err.message}`);
        process.exit(1);
    }
})();

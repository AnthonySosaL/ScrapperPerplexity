/**
 * ============================================
 * Archivo: test-assemble-video.js
 * Ubicación: /test-assemble-video.js (raíz)
 * Propósito: Probar ensamblado completo del video
 * Uso: node test-assemble-video.js
 * ============================================
 */

const FFmpegService = require('./src/services/FFmpegService');
const { logger } = require('./src/utils/helpers');
const fs = require('fs');
const path = require('path');
const resultado = require('./resultado.json');

(async function testAssemble() {
    const ffmpegService = new FFmpegService();

    try {
        logger.info("=== Test: Ensamblar Video Final ===\n");

        // Definir rutas de archivos
        const audioPath = './output/temp/audio/narration-full.mp3';
        const timestampsPath = './output/temp/audio/narration-full_timestamps.json';

        const videoPaths = [
            { section: 'hook', path: './output/temp/video-clips/hook-1.mp4', duration: 3 },
            { section: 'seccion-1', path: './output/temp/video-clips/seccion-1.mp4', duration: 12 },
            { section: 'seccion-2', path: './output/temp/video-clips/seccion-2.mp4', duration: 10 },
            { section: 'seccion-3', path: './output/temp/video-clips/seccion-3.mp4', duration: 10 },
            { section: 'cta', path: './output/temp/video-clips/cta-5.mp4', duration: 10 }
        ];

        // Cargar timestamps si existen
        let audioData = audioPath; // Fallback a string legacy
        if (fs.existsSync(timestampsPath)) {
            const timestampsData = JSON.parse(fs.readFileSync(timestampsPath, 'utf-8'));
            audioData = {
                audioPath: audioPath,
                timestamps: timestampsData
            };
            logger.info(`🎤 Timestamps cargados: ${timestampsData.word_count} palabras, ${timestampsData.duration.toFixed(2)}s\n`);
        } else {
            logger.warn(`⚠️ No se encontró archivo de timestamps\n`);
        }

        // Ensamblar
        const videoPath = await ffmpegService.assembleVideo(
            resultado.respuesta,
            videoPaths,
            audioData
        );

        // Limpiar archivos temporales
        ffmpegService.cleanProcessedFiles();

        logger.success(`\n✅ ¡PROCESO COMPLETO!`);
        logger.info(`\n🎬 Tu video está listo para subir:`);
        logger.info(`📂 ${videoPath}`);
        logger.info(`\n💡 Reprodúcelo para ver el resultado final.`);

    } catch (err) {
        logger.error(`❌ Error: ${err.message}`);
        if (err.message.includes('ffmpeg')) {
            logger.warn('\n💡 Asegúrate de tener FFmpeg instalado:');
            logger.warn('   https://ffmpeg.org/download.html');
        }
        process.exit(1);
    }
})();

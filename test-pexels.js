/**
 * Prueba del Cliente Pexels
 */
const PexelsClient = require('./src/video/PexelsClient');
const path = require('path');
const fs = require('fs');
const { logger } = require('./src/utils/helpers');

(async () => {
    try {
        logger.info("=== Probando PexelsClient ===");

        const client = new PexelsClient();
        const outputDir = path.join(__dirname, 'temp_videos');

        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir);
        }

        // 1. Buscar videos
        const query = "nature vertical";
        const videos = await client.searchVideos(query, 1);

        if (videos.length > 0) {
            const video = videos[0];
            logger.info(`Video encontrado ID: ${video.id}`);

            // 2. Obtener mejor link
            const videoUrl = client.getBestVideoFile(video);

            if (videoUrl) {
                logger.info(`URL de descarga: ${videoUrl}`);

                // 3. Descargar
                const outputPath = path.join(outputDir, `pexels_${video.id}.mp4`);
                await client.downloadVideo(videoUrl, outputPath);
            } else {
                logger.warn("No se encontró un link de video válido.");
            }
        } else {
            logger.warn("No se encontraron videos.");
        }

    } catch (err) {
        logger.error("Error en la prueba:", err);
    }
})();

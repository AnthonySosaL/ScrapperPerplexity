/**
 * ============================================
 * Archivo: PexelsClient.js
 * Ubicación: /src/services/PexelsClient.js
 * Propósito: Cliente para descargar videos de Pexels
 * Descripción: Busca y descarga videos stock según keywords con fallbacks inteligentes
 * ============================================
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('../config/config');
const { logger } = require('../utils/helpers');

class PexelsClient {
    constructor() {
        this.apiKey = config.PEXELS_API_KEY;
        this.baseUrl = 'https://api.pexels.com/videos';
        this.headers = {
            'Authorization': this.apiKey
        };
        this.outputDir = config.PATHS.TEMP_VIDEO_CLIPS || './output/temp/video-clips';
    }

    /**
     * Busca videos en Pexels por keyword
     */
    async searchVideos(query, perPage = 5) {
        try {
            logger.info(`🔎 Buscando videos: "${query}"`);

            const response = await axios.get(`${this.baseUrl}/search`, {
                headers: this.headers,
                params: {
                    query: query,
                    per_page: perPage,
                    orientation: config.pexels?.orientation || 'portrait',
                    size: 'medium'
                }
            });

            if (response.data && response.data.videos) {
                logger.success(`✅ Encontrados ${response.data.videos.length} videos para "${query}"`);
                return response.data.videos;
            } else {
                logger.warn(`⚠️ No se encontraron videos para "${query}"`);
                return [];
            }

        } catch (err) {
            logger.error(`❌ Error buscando videos: ${err.message}`);
            return [];
        }
    }

    /**
     * Obtiene el mejor archivo de video (HD portrait preferido)
     */
    getBestVideoFile(videoObj) {
        const files = videoObj.video_files || [];

        // Prioridad 1: HD + portrait
        let bestFile = files.find(f =>
            f.quality === 'hd' &&
            f.width < f.height &&
            f.file_type === 'video/mp4'
        );

        // Prioridad 2: HD cualquiera
        if (!bestFile) {
            bestFile = files.find(f =>
                f.quality === 'hd' &&
                f.file_type === 'video/mp4'
            );
        }

        // Prioridad 3: SD portrait
        if (!bestFile) {
            bestFile = files.find(f =>
                f.quality === 'sd' &&
                f.width < f.height &&
                f.file_type === 'video/mp4'
            );
        }

        // Prioridad 4: Cualquier MP4
        if (!bestFile) {
            bestFile = files.find(f => f.file_type === 'video/mp4');
        }

        if (bestFile) {
            logger.info(`📹 Seleccionado: ${bestFile.quality} ${bestFile.width}x${bestFile.height}`);
        }

        return bestFile ? bestFile.link : null;
    }

    /**
     * Extrae keywords del tema (primeras 2-3 palabras importantes)
     */
    extractKeywordsFromTema(tema) {
        // Palabras a ignorar
        const stopWords = ['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'y', 'o', 'en', 'con', 'por', 'para', 'que'];

        const words = tema.toLowerCase().split(/\s+/)
            .filter(w => w.length > 3 && !stopWords.includes(w))
            .slice(0, 3);

        const keywords = [];

        if (words.length >= 2) {
            keywords.push(words.join(' ')); // Todas juntas
            keywords.push(words[0]); // Primera palabra
            keywords.push(words[1]); // Segunda palabra
        } else if (words.length === 1) {
            keywords.push(words[0]);
        }

        return keywords;
    }

    /**
     * Obtiene keyword de fallback inteligente basado en tema y categoria
     */
    getFallbackKeyword(scriptJSON) {
        const tema = (scriptJSON.tema_principal || '').toLowerCase();
        const categoria = (scriptJSON.categoria || '').toLowerCase();

        // Intentar extraer palabra clave del tema
        const palabrasClave = {
            // Lugares
            'quito': 'quito ecuador',
            'ecuador': 'ecuador landscape',
            'guayaquil': 'guayaquil ecuador',
            'cuenca': 'cuenca ecuador',

            // Animales
            'jirafa': 'giraffe',
            'león': 'lion',
            'tigre': 'tiger',
            'elefante': 'elephant',
            'ballena': 'whale',
            'delfín': 'dolphin',
            'tiburón': 'shark',
            'águila': 'eagle',
            'serpiente': 'snake',

            // Naturaleza
            'océano': 'ocean',
            'mar': 'ocean',
            'bosque': 'forest',
            'montaña': 'mountain',
            'río': 'river',
            'desierto': 'desert',
            'volcán': 'volcano',

            // Espacio
            'espacio': 'space',
            'planeta': 'planet',
            'galaxia': 'galaxy',
            'estrella': 'stars',
            'luna': 'moon',

            // Eventos
            'fiesta': 'festival celebration',
            'festival': 'street festival',
            'celebración': 'celebration crowd',

            // Trading/Finanzas
            'trading': 'stock market',
            'finanzas': 'financial charts',
            'bolsa': 'stock exchange',

            // Otros
            'tecnología': 'technology',
            'ciudad': 'city',
            'ciencia': 'laboratory'
        };

        // Buscar palabra clave en el tema
        for (const [palabra, keyword] of Object.entries(palabrasClave)) {
            if (tema.includes(palabra)) {
                logger.info(`💡 Fallback inteligente: "${keyword}" (de "${palabra}")`);
                return keyword;
            }
        }

        // Fallback por categoría
        const fallbackCategoria = {
            'naturaleza': 'nature wildlife',
            'animales': 'wildlife animals',
            'ciencia': 'science research',
            'tecnologia': 'technology modern',
            'espacio': 'space galaxy',
            'historia': 'ancient architecture',
            'geografia': 'landscape nature',
            'curiosidades': 'nature closeup'
        };

        if (fallbackCategoria[categoria]) {
            logger.info(`💡 Fallback por categoría: "${fallbackCategoria[categoria]}"`);
            return fallbackCategoria[categoria];
        }

        // Ultra fallback genérico
        logger.warn(`⚠️ Usando fallback ultra-genérico: "nature landscape"`);
        return 'nature landscape';
    }

    /**
     * Busca videos con múltiples estrategias de fallback
     */
    async searchWithFallbacks(primaryKeyword, generalKeywords, tema) {
        const downloadedPaths = [];

        // Estrategia 1: Buscar con keyword principal
        logger.info(`   🔍 Estrategia 1: "${primaryKeyword}"`);
        let videos = await this.searchVideos(primaryKeyword, 5);

        // Estrategia 2: Si no encuentra, probar con keywords_generales
        if (videos.length === 0 && generalKeywords && generalKeywords.length > 0) {
            for (const genKeyword of generalKeywords) {
                logger.warn(`   ⚠️ Estrategia 2: keyword general "${genKeyword}"`);
                videos = await this.searchVideos(genKeyword, 5);
                if (videos.length > 0) break;
            }
        }

        // Estrategia 3: Extraer palabras clave del tema
        if (videos.length === 0 && tema) {
            const temaKeywords = this.extractKeywordsFromTema(tema);
            for (const temaKey of temaKeywords) {
                if (temaKey && temaKey.length > 0) {
                    logger.warn(`   ⚠️ Estrategia 3: palabra del tema "${temaKey}"`);
                    videos = await this.searchVideos(temaKey, 5);
                    if (videos.length > 0) break;
                }
            }
        }

        // Estrategia 4: Fallback inteligente basado en categoría
        if (videos.length === 0) {
            const fallback = this.getFallbackKeyword({ tema_principal: tema });
            logger.warn(`   ⚠️ Estrategia 4: fallback genérico "${fallback}"`);
            videos = await this.searchVideos(fallback, 5);
        }

        // Descargar los primeros 3 videos
        for (let i = 0; i < Math.min(3, videos.length); i++) {
            const videoUrl = this.getBestVideoFile(videos[i]);
            if (videoUrl) {
                const filename = `video-${Date.now()}-${i}.mp4`;
                const path = await this.downloadVideo(videoUrl, filename);
                downloadedPaths.push(path);
            }
        }

        if (downloadedPaths.length > 0) {
            logger.success(`   ✅ Descargados ${downloadedPaths.length} videos`);
        } else {
            logger.error(`   ❌ No se pudieron descargar videos`);
        }

        return downloadedPaths;
    }

    /**
     * Descarga un video desde URL
     */
    async downloadVideo(url, outputFilename) {
        try {
            // Crear directorio si no existe
            if (!fs.existsSync(this.outputDir)) {
                fs.mkdirSync(this.outputDir, { recursive: true });
                logger.info(`📁 Creado directorio: ${this.outputDir}`);
            }

            const outputPath = path.join(this.outputDir, outputFilename);

            logger.info(`📥 Descargando video...`);

            // Descargar con stream
            const response = await axios({
                url,
                method: 'GET',
                responseType: 'stream',
                timeout: 120000 // 2 minutos
            });

            const writer = fs.createWriteStream(outputPath);
            response.data.pipe(writer);

            return new Promise((resolve, reject) => {
                writer.on('finish', () => {
                    const stats = fs.statSync(outputPath);
                    logger.success(`✅ Video descargado: ${outputFilename} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
                    resolve(outputPath);
                });
                writer.on('error', reject);
            });

        } catch (err) {
            logger.error(`❌ Error descargando video: ${err.message}`);
            throw err;
        }
    }

    /**
     * Descarga videos con estrategia de búsqueda inteligente
     */
    async downloadVideosFromScript(scriptJSON) {
        try {
            logger.info("🎬 Descargando videos del script...\n");

            const downloadedVideos = [];
            let videoIndex = 1;

            // Hook
            if (scriptJSON.hook?.keyword_visual) {
                logger.info(`[${videoIndex}] Hook: "${scriptJSON.hook.keyword_visual}"`);

                const hookVideos = await this.searchWithFallbacks(
                    scriptJSON.hook.keyword_visual,
                    scriptJSON.keywords_generales,
                    scriptJSON.tema_principal
                );

                if (hookVideos.length > 0) {
                    downloadedVideos.push({
                        section: 'hook',
                        keyword: scriptJSON.hook.keyword_visual,
                        paths: hookVideos,
                        duration: scriptJSON.hook.duracion
                    });
                }

                videoIndex++;
                logger.info('');
            }

            // Secciones
            if (scriptJSON.secciones && scriptJSON.secciones.length > 0) {
                for (const seccion of scriptJSON.secciones) {
                    logger.info(`[${videoIndex}] Sección ${seccion.orden}: "${seccion.keyword_visual}"`);

                    const seccionVideos = await this.searchWithFallbacks(
                        seccion.keyword_visual,
                        scriptJSON.keywords_generales,
                        scriptJSON.tema_principal
                    );

                    if (seccionVideos.length > 0) {
                        downloadedVideos.push({
                            section: `seccion-${seccion.orden}`,
                            keyword: seccion.keyword_visual,
                            paths: seccionVideos,
                            duration: seccion.duracion
                        });
                    }

                    videoIndex++;
                    logger.info('');
                }
            }

            // CTA
            if (scriptJSON.cta?.keyword_visual) {
                logger.info(`[${videoIndex}] CTA: "${scriptJSON.cta.keyword_visual}"`);

                const ctaVideos = await this.searchWithFallbacks(
                    scriptJSON.cta.keyword_visual,
                    scriptJSON.keywords_generales,
                    scriptJSON.tema_principal
                );

                if (ctaVideos.length > 0) {
                    downloadedVideos.push({
                        section: 'cta',
                        keyword: scriptJSON.cta.keyword_visual,
                        paths: ctaVideos,
                        duration: scriptJSON.cta.duracion
                    });
                }

                logger.info('');
            }

            logger.success(`✅ Descargados ${downloadedVideos.length} grupos de videos en total\n`);

            return downloadedVideos;

        } catch (err) {
            logger.error(`❌ Error descargando videos del script: ${err.message}`);
            throw err;
        }
    }

    /**
     * Limpia videos temporales
     */
    cleanTempVideos() {
        try {
            if (fs.existsSync(this.outputDir)) {
                const files = fs.readdirSync(this.outputDir);
                files.forEach(file => {
                    fs.unlinkSync(path.join(this.outputDir, file));
                });
                logger.success(`🧹 ${files.length} videos eliminados`);
            }
        } catch (err) {
            logger.warn(`⚠️ Error limpiando videos temp: ${err.message}`);
        }
    }
}

module.exports = PexelsClient;

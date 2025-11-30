/**
 * ============================================
 * Archivo: prompts.js
 * Ubicación: /src/config/prompts.js
 * Propósito: Templates de prompts FORZANDO INGLÉS (SIN EMOJIS)
 * ============================================
 */

/**
 * Prompt EN INGLÉS - TODO debe estar en inglés
 */
const PROMPT_GENERATE_SHORT_SCRIPT = (tema) => {
  return `CRITICAL: Respond ONLY with pure JSON, NO explanations, NO additional text.
IMPORTANT: ALL text fields MUST be in ENGLISH (titulo, texto, tema_principal, etc.)

Generate a JSON script for a 45-second YouTube Short about: ${tema}

EXACT JSON FORMAT:
{
  "titulo": "string IN ENGLISH",
  "duracion_total": 45,
  "tema_principal": "string IN ENGLISH",
  "hook": {
    "texto": "string IN ENGLISH",
    "duracion": 3,
    "keyword_visual": "keyword 2-3 words in english"
  },
  "secciones": [
    {
      "orden": 1,
      "texto": "string IN ENGLISH",
      "duracion": 12,
      "keyword_visual": "keyword 2-3 words in english"
    },
    {
      "orden": 2,
      "texto": "string IN ENGLISH",
      "duracion": 10,
      "keyword_visual": "keyword 2-3 words in english"
    },
    {
      "orden": 3,
      "texto": "string IN ENGLISH",
      "duracion": 10,
      "keyword_visual": "keyword 2-3 words in english"
    }
  ],
  "cta": {
    "texto": "string IN ENGLISH",
    "duracion": 10,
    "keyword_visual": "keyword 2-3 words in english"
  },
  "keywords_generales": ["keyword1 english", "keyword2 english", "keyword3 english"],
  "categoria": "science",
  "tono": "educational"
}

CRITICAL RULES FOR keyword_visual AND keywords_generales:
- MUST be DIRECTLY related to the topic "${tema}"
- If topic mentions a SPECIFIC PLACE (city, country), INCLUDE it in keywords
- If topic mentions a SPECIFIC EVENT, INCLUDE it in keywords
- Use 2-3 word DESCRIPTIVE phrases in ENGLISH
- ALL keywords must be SEARCHABLE in stock video databases (Pexels)

EXAMPLES BY TOPIC:
Topic: "Ecuador Quito festivals"
GOOD:
- keyword_visual: "quito ecuador festival"
- keywords_generales: ["quito ecuador", "ecuadorian celebration", "street parade quito"]

BAD:
- keyword_visual: "city skyline sunrise" (too generic, doesn't mention Quito)
- keywords_generales: ["festival", "city", "celebration"] (too generic)

Topic: "Trading strategies"
GOOD:
- keyword_visual: "stock market trading"
- keywords_generales: ["trading charts", "stock exchange floor", "financial market screen"]

BAD:
- keyword_visual: "ocean waves" (not related to trading)

Topic: "Giraffes sleep patterns"
GOOD:
- keyword_visual: "giraffe standing savannah"
- keywords_generales: ["african giraffe wildlife", "savannah animals", "giraffe closeup"]

OTHER RULES:
1. ONLY JSON, NO additional text before or after
2. DO NOT use markdown blocks
3. Durations: hook=3s, sections=12+10+10s, cta=10s (total=45s)
4. DO NOT use rare Unicode characters, only basic ASCII
5. ALL TEXT MUST BE IN ENGLISH (titulo, texto, tema_principal, etc.)`;
};

/**
 * Prompt para generar metadatos de YouTube (SIN EMOJIS en el prompt)
 */
const PROMPT_YOUTUBE_METADATA = (scriptJSON) => {
  const tema = scriptJSON.tema_principal || scriptJSON.titulo || 'video';

  return `CRITICAL: Respond ONLY with pure JSON, NO explanations, NO additional text.

Generate YouTube metadata for this video:
Topic: ${tema}
Title: ${scriptJSON.titulo}

EXACT JSON FORMAT:
{
  "title": "catchy title in english (max 100 chars)",
  "description": "engaging description in english (max 5000 chars)",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "category_id": "22",
  "privacy_status": "public"
}

RULES FOR YOUTUBE METADATA:
1. Title MUST be:
   - CATCHY and click-worthy
   - SEO-optimized for YouTube Shorts
   - Maximum 100 characters
   - NO emojis or special Unicode characters
   - Create curiosity or promise value
   - Use plain text only

2. Description MUST include:
   - Brief summary of the video (2-3 sentences)
   - Key points mentioned in the video
   - Call to action (Like, Subscribe, Comment)
   - Relevant hashtags at the end
   - Maximum 5000 characters
   - NO emojis, plain text only

3. Tags:
   - 5-10 relevant keywords in English
   - NO hashtag symbol in tags
   - Mix of broad and specific keywords
   - Include topic-related terms

4. Category ID:
   - "22" = People & Blogs (default)
   - "28" = Science & Technology
   - "24" = Entertainment

5. Privacy Status:
   - "public" = publish immediately
   - "unlisted" = only people with link can see
   - "private" = only you can see

EXAMPLE FOR TRADING VIDEO:
{
  "title": "3 Trading Strategies That Made Me $10K This Month",
  "description": "Discover the exact trading strategies professionals use to make consistent profits! In this YouTube Short, I reveal 3 powerful techniques that transformed my trading game.\\n\\nWhat you will learn:\\n- Best entry and exit points\\n- Risk management secrets\\n- How to avoid common mistakes\\n\\nComment your biggest trading challenge!\\nLike if you found this helpful!\\nSubscribe for daily trading tips!\\n\\n#TradingStrategies #DayTrading #StockMarket #InvestingTips #FinancialFreedom #Shorts",
  "tags": ["trading strategies", "day trading", "stock market", "investing", "finance", "money", "wealth", "trading tips"],
  "category_id": "22",
  "privacy_status": "public"
}

EXAMPLE FOR ANIMAL FACTS VIDEO:
{
  "title": "Giraffes Sleep ONLY 30 Minutes a Day?! Shocking Facts",
  "description": "Mind-blowing fact about giraffes that will shock you! Ever wondered how much giraffes actually sleep? The answer will surprise you!\\n\\nAmazing facts:\\n- Giraffes sleep standing up\\n- They only need 30 minutes of sleep\\n- Most vulnerable time for predators\\n\\nWhat animal fact should I cover next?\\nSmash that like button!\\nSubscribe for more amazing animal facts!\\n\\n#AnimalFacts #Giraffe #Wildlife #Nature #DidYouKnow #AmazingFacts #Shorts",
  "tags": ["giraffe facts", "animal facts", "wildlife", "nature", "amazing facts", "did you know", "educational"],
  "category_id": "28",
  "privacy_status": "public"
}

IMPORTANT: 
- Respond ONLY with JSON
- NO markdown code blocks
- NO explanations before or after
- Make title CATCHY and ENGAGING
- NO emojis or special characters in title or description
- Use plain ASCII text only`;
};

/**
 * Función helper
 */
const buildPromptWithExample = (tema) => {
  return PROMPT_GENERATE_SHORT_SCRIPT(tema);
};

// Exportar
module.exports = {
  PROMPT_GENERATE_SHORT_SCRIPT,
  PROMPT_YOUTUBE_METADATA,
  buildPromptWithExample,

  CATEGORIAS_VALIDAS: [
    'science', 'nature', 'technology', 'history',
    'curiosities', 'space', 'animals', 'geography'
  ],

  TONOS_VALIDOS: [
    'educational', 'entertaining', 'amazing', 'mysterious'
  ]
};

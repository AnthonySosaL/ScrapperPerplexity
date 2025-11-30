"""
============================================
Archivo: tts.py
Ubicación: /tts.py (raíz del proyecto)
Propósito: Generar audio TTS usando edge-tts con timestamps
Uso: python tts.py "texto" "output.mp3" "voz"
============================================
"""

import asyncio
import edge_tts
import sys
import os
import json
from mutagen.mp3 import MP3

async def generate_audio_with_timestamps(text, output_file, voice="es-MX-JorgeNeural"):
    """
    Genera audio usando edge-tts y guarda timestamps de palabras
    """
    try:
        # Crear directorio SOLO si hay ruta
        output_dir = os.path.dirname(output_file)
        if output_dir and output_dir != '':
            os.makedirs(output_dir, exist_ok=True)
        
        # Listas para almacenar metadata
        words_data = []
        total_duration = 0
        
        print(f"INFO: Generando audio...")
        
        # Generar audio con metadata
        communicate = edge_tts.Communicate(text, voice)
        
        # Guardar audio y capturar metadata
        with open(output_file, "wb") as audio_file:
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    audio_file.write(chunk["data"])
                elif chunk["type"] == "WordBoundary":
                    # Capturar timing de cada palabra
                    word_info = {
                        "text": chunk.get("text", ""),
                        "start": chunk.get("offset", 0) / 10000000.0,
                        "duration": chunk.get("duration", 0) / 10000000.0
                    }
                    word_info["end"] = word_info["start"] + word_info["duration"]
                    words_data.append(word_info)
                    
                    if word_info["end"] > total_duration:
                        total_duration = word_info["end"]
        
        # Si no obtuvimos palabras WordBoundary, generar timestamps sintéticos
        if len(words_data) == 0:
            print(f"INFO: WordBoundary events no disponibles, generando timestamps sintéticos...")
            
            # Obtener duración real del audio usando mutagen
            try:
                audio = MP3(output_file)
                total_duration = audio.info.length
                print(f"INFO: Duración real del audio: {total_duration:.2f}s")
            except Exception as e:
                print(f"WARN: No se pudo leer duración del MP3: {e}")
                # Fallback a estimación (150 palabras por minuto)
                words = text.split()
                total_duration = len(words) / 2.5
                print(f"INFO: Duración estimada: {total_duration:.2f}s")
            
            # Dividir texto en palabras
            words = text.split()
            word_count = len(words)
            
            if word_count > 0:
                # Calcular duración promedio por palabra
                avg_duration_per_word = total_duration / word_count
                
                # Generar timestamps sintéticos
                current_time = 0.0
                for i, word in enumerate(words):
                    # Variación de duración basada en longitud de palabra
                    char_count = len(word)
                    # Palabras más largas toman más tiempo (aproximación simple)
                    duration = avg_duration_per_word * (0.7 + (char_count / 20))
                    
                    # Asegurar que no excedamos la duración total
                    if i == word_count - 1:
                        duration = total_duration - current_time
                    
                    word_info = {
                        "text": word,
                        "start": current_time,
                        "duration": duration,
                        "end": current_time + duration
                    }
                    words_data.append(word_info)
                    current_time += duration
        
        else:
            # Tenemos WordBoundary events, pero sin duration - calcular desde offsets
            if words_data[0].get("duration", 0) == 0 and len(words_data) > 1:
                print(f"INFO: Calculando duraciones desde offsets...")
                for i in range(len(words_data)):
                    if i < len(words_data) - 1:
                        words_data[i]["duration"] = words_data[i+1]["start"] - words_data[i]["start"]
                        words_data[i]["end"] = words_data[i+1]["start"]
                    else:
                        # Última palabra - usar duración estimada
                        words_data[i]["duration"] = 0.3
                        words_data[i]["end"] = words_data[i]["start"] + 0.3
                        total_duration = words_data[i]["end"]
        
        # Guardar timestamps en archivo JSON
        timestamps_file = output_file.replace('.mp3', '_timestamps.json')
        timestamps_data = {
            "duration": total_duration,
            "word_count": len(words_data),
            "words": words_data,
            "source": "edge-tts" if len(words_data) > 0 and words_data[0].get("start") != 0 else "synthetic"
        }
        
        with open(timestamps_file, 'w', encoding='utf-8') as f:
            json.dump(timestamps_data, f, ensure_ascii=False, indent=2)
        
        print(f"SUCCESS: {output_file}")
        print(f"TIMESTAMPS: {timestamps_file}")
        print(f"WORDS: {len(words_data)}")
        print(f"DURATION: {total_duration:.2f}s")
        
    except Exception as e:
        print(f"ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    # Argumentos: texto, archivo_salida, voz (opcional)
    if len(sys.argv) < 3:
        print("Uso: python tts.py <texto> <archivo_salida> [voz]")
        sys.exit(1)
    
    text = sys.argv[1]
    output_file = sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "es-MX-JorgeNeural"
    
    # Ejecutar
    asyncio.run(generate_audio_with_timestamps(text, output_file, voice))

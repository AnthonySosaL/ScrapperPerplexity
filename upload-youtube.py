# -*- coding: utf-8 -*-
"""
============================================
Archivo: upload-youtube.py
Ubicación: /upload-youtube.py (raíz del proyecto)
Propósito: Subir video a YouTube usando la API v3
Uso: python upload-youtube.py video.mp4 metadata.json
============================================
"""

import sys
import os
import json
import time
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

# Define el alcance para la API de YouTube
SCOPES = ['https://www.googleapis.com/auth/youtube.upload']

def get_authenticated_service():
    """Autentica con YouTube usando OAuth2"""
    creds = None
    
    # Buscar token.json en el directorio actual
    if os.path.exists('token.json'):
        creds = Credentials.from_authorized_user_file('token.json', SCOPES)
    
    # Si no hay credenciales válidas, solicitar autorización
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            print("[*] Refrescando token...")
            creds.refresh(Request())
        else:
            # Buscar client_secret.json
            client_secret_file = None
            for filename in ['client_secret.json', 'credentials.json']:
                if os.path.exists(filename):
                    client_secret_file = filename
                    break
            
            if not client_secret_file:
                print("[ERROR] No se encontro 'client_secret.json' o 'credentials.json'")
                print("[INFO] Descarga las credenciales desde: https://console.cloud.google.com/apis/credentials")
                sys.exit(1)
            
            print("[*] Usando credenciales de: {}".format(client_secret_file))
            
            flow = InstalledAppFlow.from_client_secrets_file(
                client_secret_file,
                SCOPES
            )
            
            # Genera la URL de autorización y la guarda
            auth_url, state = flow.authorization_url(prompt='consent')
            with open("auth_url.txt", "w", encoding="utf-8") as f:
                f.write(auth_url)
            
            print("\n" + "="*60)
            print("[AUTH] AUTORIZACION REQUERIDA")
            print("="*60)
            print("URL guardada en: auth_url.txt")
            print("Abre esta URL en tu navegador:")
            print(auth_url)
            print("="*60 + "\n")
            
            # Inicia el servidor local para completar la autorización
            creds = flow.run_local_server(port=8080)
            print("[OK] Autorizacion completada")
        
        # Guardar el token para la próxima vez
        with open('token.json', 'w') as token:
            token.write(creds.to_json())
        print("[OK] Token guardado en: token.json")
    
    return build('youtube', 'v3', credentials=creds)

def upload_video(youtube, video_file, metadata):
    """
    Sube un video a YouTube con los metadatos proporcionados
    
    Args:
        youtube: Servicio de YouTube autenticado
        video_file: Ruta al archivo de video
        metadata: Dict con title, description, tags, category_id, privacy_status
    """
    try:
        print("\n" + "="*60)
        print("[UPLOAD] SUBIENDO VIDEO A YOUTUBE")
        print("="*60)
        print("[*] Archivo: {}".format(os.path.basename(video_file)))
        print("[*] Titulo: {}".format(metadata.get('title', 'Sin titulo')))
        print("[*] Privacidad: {}".format(metadata.get('privacy_status', 'public')))
        print("="*60 + "\n")
        
        # Preparar el cuerpo de la solicitud
        body = {
            'snippet': {
                'title': metadata.get('title', 'Video sin titulo'),
                'description': metadata.get('description', ''),
                'tags': metadata.get('tags', []),
                'categoryId': metadata.get('category_id', '22')  # 22 = People & Blogs
            },
            'status': {
                'privacyStatus': metadata.get('privacy_status', 'public'),
                'selfDeclaredMadeForKids': False
            }
        }
        
        # Crear el objeto de carga de medios
        media = MediaFileUpload(
            video_file,
            chunksize=1024*1024,  # 1MB chunks
            resumable=True,
            mimetype='video/mp4'
        )
        
        # Crear la solicitud de inserción
        request = youtube.videos().insert(
            part='snippet,status',
            body=body,
            media_body=media
        )
        
        # Ejecutar la subida con progreso
        response = None
        print("[*] Subiendo video...")
        last_progress = 0
        
        while response is None:
            status, response = request.next_chunk()
            if status:
                progress = int(status.progress() * 100)
                if progress != last_progress:
                    print("   Progreso: {}%".format(progress))
                    last_progress = progress
        
        print("\n" + "="*60)
        print("[SUCCESS] VIDEO SUBIDO EXITOSAMENTE")
        print("="*60)
        print("[*] Video ID: {}".format(response['id']))
        print("[*] URL: https://www.youtube.com/watch?v={}".format(response['id']))
        print("[*] Estado: {}".format(response['status']['privacyStatus']))
        print("="*60 + "\n")
        
        return {
            'success': True,
            'video_id': response['id'],
            'url': "https://www.youtube.com/watch?v={}".format(response['id'])
        }
        
    except HttpError as e:
        print("\n[ERROR] HTTP: {}".format(e.resp.status))
        print("Motivo: {}".format(e.error_details))
        return {
            'success': False,
            'error': str(e)
        }
    except Exception as e:
        print("\n[ERROR] {}".format(e))
        return {
            'success': False,
            'error': str(e)
        }

def main():
    if len(sys.argv) < 3:
        print("[ERROR] Uso: python upload-youtube.py <video_file> <metadata_json>")
        print("Ejemplo: python upload-youtube.py video.mp4 metadata.json")
        sys.exit(1)
    
    video_file = sys.argv[1]
    metadata_file = sys.argv[2]
    
    # Validar que el archivo de video existe
    if not os.path.exists(video_file):
        print("[ERROR] No se encontro el archivo de video: {}".format(video_file))
        sys.exit(1)
    
    # Validar que el archivo de metadatos existe
    if not os.path.exists(metadata_file):
        print("[ERROR] No se encontro el archivo de metadatos: {}".format(metadata_file))
        sys.exit(1)
    
    # Leer metadatos
    try:
        with open(metadata_file, 'r', encoding='utf-8') as f:
            metadata = json.load(f)
    except Exception as e:
        print("[ERROR] Leyendo metadatos: {}".format(e))
        sys.exit(1)
    
    # Autenticar con YouTube
    try:
        youtube = get_authenticated_service()
    except Exception as e:
        print("[ERROR] En autenticacion: {}".format(e))
        sys.exit(1)
    
    # Subir el video
    result = upload_video(youtube, video_file, metadata)
    
    # Guardar resultado
    result_file = metadata_file.replace('.json', '_result.json')
    with open(result_file, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
    
    if result['success']:
        print("[OK] Resultado guardado en: {}".format(result_file))
        sys.exit(0)
    else:
        print("[ERROR] Error guardado en: {}".format(result_file))
        sys.exit(1)

if __name__ == '__main__':
    main()

"""Read-only voice services. Neither endpoint imports or writes shelter memory."""

import os
from pathlib import Path
from urllib.parse import quote

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).with_name('.env'))
router = APIRouter()
MAX_AUDIO_BYTES = 10 * 1024 * 1024
AUDIO_TYPES = {'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'application/octet-stream'}


def setting(name: str) -> str:
    value = os.getenv(name, '').strip()
    if not value:
        raise HTTPException(503, 'Voice service is not configured on the backend. Manual text input remains available.')
    return value


async def provider_request(url: str, **kwargs) -> httpx.Response:
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            response = await client.post(url, **kwargs)
    except httpx.TimeoutException:
        raise HTTPException(504, 'Voice provider timed out. Please retry or use the text.') from None
    except httpx.HTTPError:
        raise HTTPException(502, 'Voice provider could not be reached. Please retry or use the text.') from None
    if not response.is_success:
        # Never forward provider bodies, request headers, or credentials to the client.
        raise HTTPException(502, f'Voice provider rejected the request (HTTP {response.status_code}). Please retry or use the text.')
    return response


@router.post('/transcribe')
async def transcribe(request: Request):
    content_type = request.headers.get('content-type', '').split(';')[0].strip().lower()
    if content_type not in AUDIO_TYPES:
        raise HTTPException(415, 'Unsupported audio format. Use browser recording or manual text.')
    key = setting('DEEPGRAM_API_KEY')
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_AUDIO_BYTES:
            raise HTTPException(413, 'Recording exceeds 10 MiB. Please record a shorter correction.')
        chunks.append(chunk)
    if not size:
        raise HTTPException(422, 'Recording is empty. Please try again or type the correction.')
    response = await provider_request(
        'https://api.deepgram.com/v1/listen',
        params={'model': 'nova-3', 'smart_format': 'true'},
        headers={'Authorization': f'Token {key}', 'Content-Type': request.headers['content-type']},
        content=b''.join(chunks),
    )
    try:
        transcript = response.json()['results']['channels'][0]['alternatives'][0]['transcript']
    except (ValueError, KeyError, IndexError, TypeError):
        raise HTTPException(502, 'Transcription provider returned an invalid response. Manual text remains available.') from None
    if not isinstance(transcript, str) or not transcript.strip():
        raise HTTPException(422, 'No speech was recognized. Please try again or type the correction.')
    return {'transcript': transcript.strip()}


class NarrationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


@router.post('/narrate')
async def narrate(body: NarrationRequest):
    if not body.text.strip():
        raise HTTPException(422, 'Narration text is empty.')
    key = setting('ELEVENLABS_API_KEY')
    voice = setting('ELEVENLABS_VOICE_ID')
    model = setting('ELEVENLABS_MODEL_ID')
    response = await provider_request(
        f'https://api.elevenlabs.io/v1/text-to-speech/{quote(voice, safe="")}',
        params={'output_format': 'mp3_44100_128'},
        headers={'xi-api-key': key, 'Accept': 'audio/mpeg'},
        json={'text': body.text, 'model_id': model},
    )
    if not response.content or not response.headers.get('content-type', '').startswith('audio/'):
        raise HTTPException(502, 'Narration provider returned no playable audio. Text remains available.')
    return Response(response.content, media_type='audio/mpeg', headers={'Cache-Control': 'no-store'})

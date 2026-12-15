"""Voice contract tests use fake providers; no API key, audio, or memory is stored."""
import asyncio
import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import voice


@pytest.fixture
def api(monkeypatch):
    for name in ['DEEPGRAM_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID', 'ELEVENLABS_MODEL_ID']:
        monkeypatch.setenv(name, 'test-value')
    app = FastAPI()
    app.include_router(voice.router)
    return TestClient(app)


def test_transcription_uses_nova3_without_saving(api, monkeypatch):
    calls = []
    async def provider(url, **kwargs):
        calls.append((url, kwargs))
        return httpx.Response(200, json={'results': {'channels': [{'alternatives': [{'transcript': ' Review this correction. '}]}]}})
    monkeypatch.setattr(voice, 'provider_request', provider)
    result = api.post('/transcribe', content=b'audio-data', headers={'Content-Type': 'audio/webm;codecs=opus'})
    assert result.status_code == 200
    assert result.json() == {'transcript': 'Review this correction.'}
    assert calls[0][1]['params']['model'] == 'nova-3'
    assert calls[0][1]['content'] == b'audio-data'
    assert calls[0][1]['headers']['Authorization'] == 'Token test-value'
    assert 'test-value' not in result.text


def test_audio_rejections(api, monkeypatch):
    assert api.post('/transcribe', content=b'a', headers={'Content-Type': 'text/plain'}).status_code == 415
    assert api.post('/transcribe', content=b'', headers={'Content-Type': 'audio/webm'}).status_code == 422
    monkeypatch.setattr(voice, 'MAX_AUDIO_BYTES', 3)
    assert api.post('/transcribe', content=b'1234', headers={'Content-Type': 'audio/webm'}).status_code == 413
    monkeypatch.delenv('DEEPGRAM_API_KEY')
    result = api.post('/transcribe', content=b'a', headers={'Content-Type': 'audio/webm'})
    assert result.status_code == 503


@pytest.mark.parametrize('data', [{}, {'results': {'channels': []}}, {'results': {'channels': [{'alternatives': [{'transcript': ''}]}]}}])
def test_bad_or_empty_transcription(api, monkeypatch, data):
    async def provider(*args, **kwargs):
        return httpx.Response(200, json=data)
    monkeypatch.setattr(voice, 'provider_request', provider)
    assert api.post('/transcribe', content=b'a', headers={'Content-Type': 'audio/webm'}).status_code in (422, 502)


def test_narration_uses_configured_voice_and_model(api, monkeypatch):
    calls = []
    async def provider(url, **kwargs):
        calls.append((url, kwargs))
        return httpx.Response(200, content=b'mp3-test-audio', headers={'Content-Type': 'audio/mpeg'})
    monkeypatch.setattr(voice, 'provider_request', provider)
    response = api.post('/narrate', json={'text': 'The actual recommendation.'})
    assert response.status_code == 200
    assert response.headers['content-type'] == 'audio/mpeg'
    assert response.headers['cache-control'] == 'no-store'
    assert response.content == b'mp3-test-audio'
    assert calls[0][0].endswith('/test-value')
    assert calls[0][1]['json'] == {'text': 'The actual recommendation.', 'model_id': 'test-value'}
    assert calls[0][1]['headers']['xi-api-key'] == 'test-value'


def test_narration_validation_and_config(api, monkeypatch):
    assert api.post('/narrate', json={'text': ' '}).status_code == 422
    assert api.post('/narrate', json={'text': 'a' * 5001}).status_code == 422
    monkeypatch.delenv('ELEVENLABS_VOICE_ID')
    assert api.post('/narrate', json={'text': 'Read this.'}).status_code == 503


def test_invalid_narration_audio(api, monkeypatch):
    async def provider(*args, **kwargs):
        return httpx.Response(200, json={'error': 'not audio'})
    monkeypatch.setattr(voice, 'provider_request', provider)
    assert api.post('/narrate', json={'text': 'Read this.'}).status_code == 502


def test_provider_errors_are_sanitized(monkeypatch):
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, *args, **kwargs): return httpx.Response(401, text='private-provider-details')
    monkeypatch.setattr(voice.httpx, 'AsyncClient', FakeClient)
    with pytest.raises(voice.HTTPException) as error:
        asyncio.run(voice.provider_request('https://example.invalid'))
    assert error.value.status_code == 502
    assert 'private-provider-details' not in error.value.detail

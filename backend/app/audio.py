"""Audio intake (Agent 2): upload -> temp file -> ffmpeg 16 kHz mono WAV -> duration check.

Privacy: children's audio lives only inside a private temp directory created by
``tempfile.mkdtemp`` and that whole directory is removed in a ``finally`` block
when the ``prepared_audio`` context exits — on success, on validation errors and
on transcription errors alike. Nothing audio-related is ever stored.
"""
from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import shutil
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from typing import AsyncIterator

from app.config import settings
from app.routes.errors import ApiError

log = logging.getLogger("padho.audio")

CHUNK = 256 * 1024
FFMPEG_TIMEOUT_SEC = 60
_ALLOWED_SUFFIXES = {".webm", ".ogg", ".oga", ".opus", ".wav", ".mp4", ".m4a", ".mp3", ".aac", ".3gp"}


@dataclass
class PreparedAudio:
    dir: str
    source_path: str
    wav_path: str
    duration_sec: float


def _suffix(filename: str | None) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    return ext if ext in _ALLOWED_SUFFIXES else ".bin"


async def _save_upload(upload, dest: str, max_bytes: int) -> int:
    """Stream the upload to ``dest``; abort with audio_too_large past ``max_bytes``."""
    size = 0
    with open(dest, "wb") as fh:
        while True:
            chunk = await upload.read(CHUNK)
            if not chunk:
                break
            size += len(chunk)
            if size > max_bytes:
                raise ApiError("audio_too_large")
            fh.write(chunk)
    return size


def _convert_to_wav(src: str, dst: str, max_sec: float) -> None:
    # Stop decoding slightly past the limit so a huge file can't keep ffmpeg busy;
    # the duration check below then reports audio_too_long.
    cmd = [
        "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-i", src, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
        "-t", f"{max_sec + 1:.2f}", "-f", "wav", dst,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, timeout=FFMPEG_TIMEOUT_SEC)
    except FileNotFoundError as e:  # ffmpeg missing: a server problem, not the child's audio
        raise RuntimeError("ffmpeg is not installed or not on PATH") from e
    except subprocess.TimeoutExpired as e:
        raise ApiError("audio_invalid") from e
    if proc.returncode != 0 or not os.path.exists(dst):
        log.info("ffmpeg rejected upload: %s", proc.stderr.decode("utf-8", "replace")[-300:])
        raise ApiError("audio_invalid")


def wav_duration_sec(path: str) -> float:
    try:
        with contextlib.closing(wave.open(path, "rb")) as w:
            rate = w.getframerate()
            return w.getnframes() / float(rate) if rate else 0.0
    except (wave.Error, EOFError, OSError) as e:
        raise ApiError("audio_invalid") from e


@contextlib.asynccontextmanager
async def prepared_audio(upload) -> AsyncIterator[PreparedAudio]:
    """Validate + convert an UploadFile. ALL temp files are deleted on exit, always."""
    tmp_dir = tempfile.mkdtemp(prefix="padho-audio-")
    try:
        src = os.path.join(tmp_dir, "input" + _suffix(getattr(upload, "filename", None)))
        wav = os.path.join(tmp_dir, "audio16k.wav")
        size = await _save_upload(upload, src, settings.MAX_AUDIO_BYTES)
        if size == 0:
            raise ApiError("audio_invalid", message_en="Audio file is empty.")
        await asyncio.to_thread(_convert_to_wav, src, wav, settings.MAX_AUDIO_SEC)
        duration = wav_duration_sec(wav)
        if duration <= 0:
            raise ApiError("no_speech")
        if duration > settings.MAX_AUDIO_SEC:
            raise ApiError("audio_too_long")
        yield PreparedAudio(dir=tmp_dir, source_path=src, wav_path=wav, duration_sec=round(duration, 2))
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

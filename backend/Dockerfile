FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 VOICE_DIR=/app/voices

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

RUN mkdir -p /app/voices
COPY data/voices/ /app/voices/

# Ensure both Hindi and English Piper voices are baked into the image.
RUN python -c "import urllib.request, pathlib; \
d = pathlib.Path('/app/voices'); \
files = { \
  'hi_IN-priyamvada-medium.onnx': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx', \
  'hi_IN-priyamvada-medium.onnx.json': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx.json', \
  'en_US-amy-medium.onnx': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx', \
  'en_US-amy-medium.onnx.json': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx.json', \
}; \
[urllib.request.urlretrieve(u, d / n) for n, u in files.items() if not (d / n).exists()]"

COPY main.py .

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

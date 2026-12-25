# Waveviwer - imagem do servico. A musica entra por /musica (so leitura); contas, capas e progresso ficam em /data.
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 WV_DATA=/data WV_MUSICA=/musica WV_TAREFAS=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && python -c "import imageio_ffmpeg as f; print(f.get_ffmpeg_exe())"
COPY app.py biblioteca.py cores.py ./
COPY static ./static
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8090/healthz',timeout=4)"
# 1 processo (a leitura da pasta e as travas ficam em memoria), muitas threads: cada musica tocando segura uma
CMD ["gunicorn", "-w", "1", "--threads", "48", "--timeout", "180", "-b", "0.0.0.0:8090", "app:get_app()"]

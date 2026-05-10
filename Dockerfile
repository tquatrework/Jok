FROM python:3.12-slim

WORKDIR /app

COPY server.py .
COPY game/ ./game/

EXPOSE 9999

CMD ["python3", "server.py"]

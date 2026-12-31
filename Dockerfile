FROM python:3.12-slim

WORKDIR /app
COPY public ./public
COPY servidor ./servidor

ENV HOST=0.0.0.0
ENV PORT=8080

EXPOSE 8080

CMD ["python3", "servidor/servidor.py"]

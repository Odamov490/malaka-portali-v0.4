FROM node:22-slim
WORKDIR /app/backend
COPY backend/package.json backend/server.js backend/backup.js ./
COPY backend/core ./core
COPY frontend ../frontend
RUN mkdir -p /app/data /app/backups && chown -R node:node /app/data /app/backups
USER node
ENV HOST=0.0.0.0 PORT=8080 DB_FILE=/app/data/portal.sqlite
# Baza shu papkada. Doimiy diskka ulanmasa, yangi versiya qo‘yilganda o‘chib ketadi.
VOLUME ["/app/data","/app/backups"]
EXPOSE 8080
CMD ["node","server.js"]

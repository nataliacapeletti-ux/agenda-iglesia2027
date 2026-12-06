FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
# La base de datos vive en un volumen persistente montado en /data
ENV DB_PATH=/data/agenda.db PORT=8080 FORCE_HTTPS=1
EXPOSE 8080
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]

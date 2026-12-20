FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=5001

WORKDIR /app
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --omit=dev --prefix /app/backend

COPY backend ./backend
COPY database ./database
RUN mkdir -p /app/backend/uploads \
    && chown -R node:node /app/backend

WORKDIR /app/backend
USER node
EXPOSE 5001
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:5001/api/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]

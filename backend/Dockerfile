FROM node:22-alpine

ARG AWS_RDS_CA_BUNDLE_SHA256=90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b

RUN apk add --no-cache ca-certificates \
    && mkdir -p /usr/local/share/ca-certificates \
    && wget -q https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem \
      -O /usr/local/share/ca-certificates/aws-rds-global-bundle.pem \
    && echo "${AWS_RDS_CA_BUNDLE_SHA256}  /usr/local/share/ca-certificates/aws-rds-global-bundle.pem" \
      | sha256sum -c - \
    && chmod 0644 /usr/local/share/ca-certificates/aws-rds-global-bundle.pem

ENV NODE_ENV=production \
    PORT=5001 \
    PGSSLROOTCERT=/usr/local/share/ca-certificates/aws-rds-global-bundle.pem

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

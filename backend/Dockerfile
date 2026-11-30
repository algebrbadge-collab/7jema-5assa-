FROM node:20-alpine

ENV NODE_ENV=production \
    PORT=3001 \
    TZ=Africa/Tunis

WORKDIR /app

RUN apk add --no-cache tzdata tini

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node . .
RUN mkdir -p uploads && chown -R node:node uploads

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]

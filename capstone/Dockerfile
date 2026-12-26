FROM node:22-bookworm-slim
WORKDIR /course/capstone
COPY capstone/package.json capstone/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY capstone/app.mjs capstone/db.mjs capstone/notices.mjs capstone/observe-api.mjs capstone/serve.mjs ./
COPY chapters/ /course/chapters/
USER node
CMD ["node", "serve.mjs", "api"]

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src ./src
COPY rules.js correlation.js replay.js detect.js seed.js build-demo.mjs ./
COPY ml/model.json ./ml/
COPY public/index.html public/demo.html public/Inter-LICENSE.txt ./public/
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY package.json *.js ./
COPY ml/model.json ./ml/
RUN mkdir reports && chown node:node reports
USER node
ENV DEMO=false HOST=0.0.0.0
EXPOSE 4310
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+ (process.env.PORT || 4310) + '/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]

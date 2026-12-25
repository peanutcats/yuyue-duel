FROM node:24-alpine
# WeChat CloudRun installs its per-container OpenAPI certificate at startup.
# Keep the OS certificate update utility available for that initialization.
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server/ ./server/
COPY js/core.js js/achievements.js js/journey.js js/tournament.js js/cup-trial.js js/cup-expedition.js js/cup-cards.js js/cup-loadout.js js/cup-evolution.js js/cup-relics.js js/roster.js js/cloud-save.js js/match.js js/ai.js js/state.js js/emote.js ./js/
COPY minigame/src/ai-2d.js ./minigame/src/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
USER node
# Load the server, side court and tournament rules inside the image.
# Missing modules must fail the build, before the cloud startup hook runs.
RUN node -e "require('./server/index.js'); const { YY } = require('./server/rooms.js'); YY.createMatch({ courtMode: '2d' }).step(YY.C.DT); require('node:assert/strict').equal(YY.CupTrial.evolution.tiers.length, 7);"
# Node also has a bundled trust store: explicitly include CloudRun's certificate.
# This file is injected by the platform at runtime, never bundled from a laptop.
ENV NODE_EXTRA_CA_CERTS=/app/cert/certificate.crt
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.js"]

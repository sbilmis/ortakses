FROM docker.io/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src/ src/
COPY practice/ practice/
COPY scripts/ scripts/
RUN npm run artifacts && npm run practice:build

FROM base AS practice
COPY --from=build /app/.practice-site/ .practice-site/
COPY scripts/serve-practice.mjs scripts/serve-shared-trial.mjs scripts/serve-concept.mjs scripts/
COPY concept/ concept/
COPY LICENSE ./
RUN mkdir -p /var/lib/ortakses && chown node:node /var/lib/ortakses
ENV ORTAKSES_DATA_DIR=/var/lib/ortakses
USER node
EXPOSE 8080
CMD ["node", "scripts/serve-practice.mjs", "--container"]

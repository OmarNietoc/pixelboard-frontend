# ─────────────────────────────────────────────────────────────
# PixelBoard Frontend — Dockerfile multi-stage
# Stage 1 (builder):    instala deps y compila el bundle React
# Stage 2 (production): nginx sirve los estáticos, sin Node.js
# ─────────────────────────────────────────────────────────────

# ── Stage 1: build ───────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copiar manifiestos primero (aprovecha caché de capas Docker)
COPY package*.json ./

# Instalar todas las dependencias (incluyendo devDependencies para el build)
RUN npm ci && npm cache clean --force

# Copiar código fuente
COPY . .

# Construir bundle de producción
# Las variables VITE_ se inyectan en build time vía ARG
ARG VITE_API_URL=http://localhost:8080
ARG VITE_WS_URL=http://localhost:8080
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_WS_URL=$VITE_WS_URL

RUN npm run build

# ── Stage 2: producción con nginx ────────────────────────────
FROM nginx:alpine AS production

# Metadata
LABEL maintainer="PixelBoard Team"
LABEL description="PixelBoard Frontend — nginx static server"

# Eliminar config default de nginx y copiar la nuestra
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar el bundle compilado desde el stage anterior
COPY --from=builder /app/dist /usr/share/nginx/html

# nginx:alpine ya corre con usuario no root (nginx) por defecto
# Puerto 80 no requiere privilegios en este contexto

EXPOSE 80

# Health check nativo de Docker
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]

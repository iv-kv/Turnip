# Multi-stage build:
#   dev   - Vite dev server with live reload (used by docker-compose)
#   build - compiles the app to static files in /app/dist
#   prod  - nginx serves those files and forwards /api to the backend

# ---- dev ----
FROM node:22-alpine AS dev
WORKDIR /app
# Install dependencies first: this layer is cached until package*.json changes.
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---- build ----
FROM dev AS build
RUN npm run build

# ---- prod ----
FROM nginx:1.27-alpine AS prod
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

FROM node:24-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci --legacy-peer-deps
COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
ARG VITE_ADSENSE_CLIENT=
ENV VITE_ADSENSE_CLIENT=${VITE_ADSENSE_CLIENT}
ARG VITE_ADSENSE_LOGIN_SLOT=
ENV VITE_ADSENSE_LOGIN_SLOT=${VITE_ADSENSE_LOGIN_SLOT}
RUN npm run build

FROM nginx:1.28-alpine AS production
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

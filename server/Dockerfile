# Stage 1: install dependencies
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev

# Stage 2: small final image
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json index.js models.js ./
COPY lib ./lib
COPY middleware ./middleware
COPY routes ./routes
USER node
EXPOSE 5000
CMD ["node", "index.js"]
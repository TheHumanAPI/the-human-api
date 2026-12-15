FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# SQLite db lives in /data so it can be mounted as a volume
RUN mkdir -p /data

EXPOSE 3000

CMD ["node", "index.js"]

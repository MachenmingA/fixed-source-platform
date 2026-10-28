FROM node:22-alpine
WORKDIR /app
ENV HOST=0.0.0.0
ENV PORT=5178
COPY package.json server.js ./
COPY src ./src
COPY public ./public
EXPOSE 5178
CMD ["node", "server.js"]

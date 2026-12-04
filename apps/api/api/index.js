// Point d'entrée Vercel : l'API NestJS compilée (dist/) servie comme fonction serverless.
// L'application est initialisée une fois par instance, puis réutilisée entre les requêtes.
const { createApp } = require('../dist/apps/api/src/main.js');

let handler;

module.exports = async (req, res) => {
  if (!handler) {
    const app = await createApp();
    await app.init();
    handler = app.getHttpAdapter().getInstance();
  }
  return handler(req, res);
};

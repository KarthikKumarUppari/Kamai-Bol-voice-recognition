// Kamai Bol static server (Express). Run: npm install && npm start, then open http://localhost:8080 in Chrome.
// localhost counts as a secure context, so the browser allows microphone access without HTTPS.
// Records never reach this server: everything is stored in the browser's IndexedDB.
const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 8080;

app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: 0 }));

if (require.main === module) {
  app.listen(PORT, () => console.log('Kamai Bol running at http://localhost:' + PORT));
}
module.exports = app;

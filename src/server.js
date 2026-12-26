require('dotenv').config();
const app = require('./app');
const { seed } = require('./config/seed');

seed();
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Library system running at http://localhost:${port}`));

require('dotenv').config();
const app = require('./app');
const { seed } = require('./config/seed');
const { runDailyJobs } = require('./services/jobs');

seed();
runDailyJobs();
setInterval(runDailyJobs, 3600000).unref();

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Library system running at http://localhost:${port}`));

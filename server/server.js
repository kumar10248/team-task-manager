const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config(); // Fallback for cwd
require('./src/config/db');
const app = require('./app');

const PORT = Number(process.env.PORT);
if (!PORT) {
  console.error('❌ PORT is not configured in environment variables (.env).');
  process.exit(1);
}
app.listen(PORT, () => {
    console.log(`Server is running at PORT ${PORT}`);
});
// Deliver held notifications for focus sessions that expired without an explicit stop.
const { releaseExpiredFocus } = require('./src/utils/focus');
const focusSweep = setInterval(() => {
  releaseExpiredFocus().catch((err) => console.error('Focus sweep error:', err.message));
}, 60 * 1000);
focusSweep.unref();

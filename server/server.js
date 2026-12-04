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
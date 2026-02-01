console.log('Starting...');

import('dotenv').then(({ config }) => {
  config();
  console.log('DATABASE_URL:', process.env.DATABASE_URL);
  console.log('Loaded!');
}).catch(err => {
  console.error('Error:', err);
});

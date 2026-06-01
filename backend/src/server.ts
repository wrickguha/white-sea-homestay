import app from './app';

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`===========================================`);
  console.log(`  WHITE SEA HOMESTAY API SERVER IS ACTIVE  `);
  console.log(`  Listening on: http://localhost:${PORT}      `);
  console.log(`  Environment: ${process.env.NODE_ENV || 'development'}  `);
  console.log(`===========================================`);
});

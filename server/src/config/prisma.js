const { PrismaClient } = require('@prisma/client');

// Singleton PrismaClient prevents connection pool exhaustion during hot reloads
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

module.exports = prisma;

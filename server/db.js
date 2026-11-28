/**
 * One shared Prisma client for the whole server.
 * In development nodemon restarts the process, but tests / hot reloads may
 * require this file more than once — the global keeps a single connection.
 */
const { PrismaClient } = require("@prisma/client");

/** @type {typeof globalThis & { __kadePrisma?: PrismaClient }} */
const g = globalThis;

const prisma = g.__kadePrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.__kadePrisma = prisma;

module.exports = prisma;

#!/usr/bin/env node
/**
 * Production server for ColourPix Next.js application
 * Runs on Plesk with Node.js
 * 
 * This is a simple wrapper that starts the Next.js server in production mode.
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Set production environment
process.env.NODE_ENV = 'production';

// Start Next.js server
const nextServer = spawn('node_modules/.bin/next', ['start', '--port', PORT.toString()], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true,
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  nextServer.kill('SIGTERM');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  nextServer.kill('SIGINT');
  process.exit(0);
});

nextServer.on('exit', (code) => {
  process.exit(code || 0);
});

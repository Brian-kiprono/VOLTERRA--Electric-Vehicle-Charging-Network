/**
 * VOLTERRA Demonstration Data Seeder Guidance Script
 *
 * Because VOLTERRA enforces strict Firestore security rules requiring verified admin
 * authentication to seed stations/networks/integrations, run seeding either:
 *   1) From the Admin Console UI (/admin -> "Seed 8 Demo Stations") while signed in as admin, OR
 *   2) Via a Firebase Admin SDK service account in a trusted CI/local terminal:
 *
 *      export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccountKey.json"
 *      node scripts/seed-demo.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
if (!fs.existsSync(configPath)) {
  console.error('Missing firebase-applet-config.json. Provision Firebase before seeding.');
  process.exit(1);
}

const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
console.log(`VOLTERRA Project: ${cfg.projectId} | Database: ${cfg.firestoreDatabaseId || '(default)'}`);
console.log('To seed demonstration stations safely under Firestore Security Rules:');
console.log('1. Sign in as a verified administrator at /login');
console.log('2. Open /admin and click "Seed 8 Demo Stations"');

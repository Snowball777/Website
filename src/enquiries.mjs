import { DatabaseSync } from 'node:sqlite';
import { enquiryPath } from './enquiry-store.mjs';

const path = enquiryPath();
try {
  const db = new DatabaseSync(path,{readOnly:true});
  try {
    const records = db.prepare('SELECT * FROM enquiries ORDER BY id DESC').all();
    process.stdout.write(JSON.stringify(records,null,2)+'\n');
  } finally {
    db.close();
  }
} catch (error) {
  console.error('Could not read enquiries. Start the website first and check the data directory.');
  process.exitCode = 1;
}

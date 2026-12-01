import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const defaultDirectory = fileURLToPath(new URL('../.data/',import.meta.url));

export function enquiryPath(directory = process.env.BLTES_DATA_DIR || defaultDirectory) {
  return join(resolve(directory),'enquiries.sqlite');
}

export function createEnquiryStore(path) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path),{recursive:true,mode:0o700});
    // Create the database privately before SQLite opens it.
    closeSync(openSync(path,'a',0o600));
  }
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS enquiries (
      id INTEGER PRIMARY KEY,
      received_at TEXT NOT NULL,
      name TEXT NOT NULL,
      company TEXT NOT NULL,
      email TEXT NOT NULL,
      telephone TEXT NOT NULL,
      industry TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL
    ) STRICT;`);
  const insert = db.prepare(`INSERT INTO enquiries
    (received_at,name,company,email,telephone,industry,subject,message)
    VALUES (?,?,?,?,?,?,?,?)`);
  return {
    save(values,industry) {
      insert.run(new Date().toISOString(),values.name,values.company,values.email,values.telephone,industry,values.subject,values.message);
    },
    close() { db.close(); }
  };
}

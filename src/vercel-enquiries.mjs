import { createVercelEnquiryStore } from './vercel-enquiry-store.mjs';

const store = createVercelEnquiryStore({
  url:process.env.UPSTASH_REDIS_REST_URL,
  token:process.env.UPSTASH_REDIS_REST_TOKEN
});
try {
  process.stdout.write(JSON.stringify(await store.list(),null,2)+'\n');
} catch {
  console.error('Could not read enquiries. Check the private storage settings.');
  process.exitCode = 1;
}

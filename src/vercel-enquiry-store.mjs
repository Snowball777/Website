// Upstash's Redis REST endpoint is durable across Vercel function instances.
// No enquiry is acknowledged unless the provider confirms the write.
export function createVercelEnquiryStore({url,token,request = fetch}) {
  async function command(args) {
    if (!url || !token) throw new Error('Enquiry storage is not configured');
    const endpoint = new URL(url);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error('Enquiry storage requires a secure REST endpoint');
    }
    const response = await request(endpoint,{
      method:'POST',
      headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify(args),
      signal:AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Enquiry storage request failed');
    const data = await response.json();
    if (data.error || !('result' in data)) throw new Error('Enquiry storage did not confirm the request');
    return data.result;
  }
  return {
    async save(values,industry) {
      const entry = JSON.stringify({
        received_at:new Date().toISOString(),name:values.name,company:values.company,
        email:values.email,telephone:values.telephone,industry,subject:values.subject,message:values.message
      });
      const result = await command(['LPUSH','bltes:enquiries',entry]);
      if (!Number.isSafeInteger(result) || result < 1) throw new Error('Enquiry storage did not confirm the write');
    },
    async list() {
      const result = await command(['LRANGE','bltes:enquiries','0','-1']);
      if (!Array.isArray(result)) throw new Error('Enquiry storage returned an unexpected response');
      return result.map(entry => JSON.parse(entry));
    }
  };
}

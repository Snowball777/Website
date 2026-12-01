// The public Hercules form's field rules. The preview keeps its local endpoint.
export const industryChoices = Object.freeze({
  chemical:'Chemical', fmcg:'FMCG', mining:'Mining', industrial:'Industrial processing', other:'Other'
});

const limits = Object.freeze({name:120,company:160,email:200,telephone:40,industry:24,subject:200,message:5000});

export function validateEnquiry(formData) {
  const values = Object.fromEntries(Object.keys(limits).map(field => [
    field,String(formData.get(field) ?? (field === 'telephone' ? formData.get('phone') : '') ?? '').trim()
  ]));
  const industry = Object.entries(industryChoices).find(([code,label]) => values.industry === code || values.industry === label);
  const errors = {};
  const set = (field,message) => { errors[field] ??= message; };
  if (values.name.length < 2) set('name','Please enter your name');
  if (!/^(?!\.)(?!.*\.\.)[A-Z0-9_'+.-]*[A-Z0-9_+-]@(?:[A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i.test(values.email)) {
    set('email','Please enter a valid email address');
  }
  if (!/^[+()\d\s-]*$/.test(values.telephone)) set('telephone','Please enter a valid telephone number');
  if (!industry) set('industry','Please select an industry');
  if (values.subject.length < 3) set('subject','Please enter a subject');
  if (values.message.length < 10) set('message','Please tell us a little more about your requirement');
  for (const [field,max] of Object.entries(limits)) {
    if (values[field].length > max) set(field,`Use ${max} characters or fewer`);
    if (field !== 'message' && /[\r\n\0]/.test(values[field])) set(field,'Enter this field on one line');
  }
  return {values,errors,industry:industry?.[1]};
}

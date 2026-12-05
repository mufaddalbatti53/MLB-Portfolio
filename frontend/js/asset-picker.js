const images = [
  ['Formal portrait','mufaddal-battiwala-full-stack-developer.jpg'],
  ['Fountain portrait','mufaddal-by-the-fountain.webp'],
  ['CompliScan dashboard','work/compliscan.webp'],
  ['Luqmanjee Autocentre','work/autocentre.webp'],
  ['Nazafat','work/nazafat.webp'],
  ['WGS Order Processing','work/orders.webp'],
  ['WGS Payment Tracker','work/payment.webp'],
  ['Portfolio homepage','work/portfolio.webp']
];

export function assetPicker(control, pdf = false) {
  const label = document.createElement('label');
  label.className = 'desk-asset-picker';
  label.append(pdf ? 'Choose a portfolio PDF' : 'Choose a portfolio image');
  const select = document.createElement('select');
  select.append(new Option('Select a file…',''));
  const base = document.querySelector('link[rel="canonical"]').href;
  for (const [title,file] of pdf ? [['Portfolio résumé','mufaddal-battiwala-resume.pdf']] : images) {
    select.append(new Option(title,new URL('./assets/'+file,base).href));
  }
  select.addEventListener('change',()=>{
    if(!select.value) return;
    control.value=select.value;
    control.dispatchEvent(new Event('input',{bubbles:true}));
    control.dispatchEvent(new Event('change',{bubbles:true}));
    select.value='';
  });
  label.append(select);
  return label;
}

import { sections, readDefaults } from './homepage-content.js';
import { assetPicker } from './asset-picker.js';
import { getHomepage, saveHomepage } from './admin-api.js?v=desk-2';

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function action(label, fn) {
  const btn = node('button',label,'desk-action');
  btn.type = 'button';
  btn.addEventListener('click',fn);
  return btn;
}
function group(title) {
  const details = node('details',null,'desk-group');
  details.append(node('summary',title));
  return details;
}

function editList(form, title, starting, original) {
  const section = group(title);
  const list = node('div',null,'desk-entry-list');
  const add = action('Add entry',()=>{append({label:'',description:''}); changed(); list.lastChild.querySelector('input').focus();});
  const changed = () => {
    add.disabled = list.children.length >= 12;
    form.dispatchEvent(new Event('input',{bubbles:true}));
  };
  function append(entry) {
    const row = node('fieldset',null,'desk-entry');
    const name = node('input');
    const description = node('textarea');
    for (const [title,control,value,max] of [['Title', name,entry.label,80],['Description',description,entry.description,600]]) {
      const label = node('label',title);
      control.value=value; control.required=true; control.maxLength=max;
      label.append(control); row.append(label);
    }
    const actions=node('div',null,'desk-entry-actions');
    actions.append(action('Move up',()=>{
      if(row.previousElementSibling){list.insertBefore(row,row.previousElementSibling); changed();}
    }),action('Move down',()=>{
      if(row.nextElementSibling){list.insertBefore(row.nextElementSibling,row); changed();}
    }),action('Remove',()=>{
      if(list.children.length===1){description.setCustomValidity('Keep at least one entry, or restore the defaults.');description.reportValidity();description.setCustomValidity('');return;}
      row.remove();changed();
    }));
    row.append(actions);list.append(row);
  }
  starting.forEach(append);
  add.disabled=list.children.length>=12;
  section.append(list,add,action('Restore defaults',()=>{list.replaceChildren();original.forEach(append);changed();}));
  form.append(section);
  return () => Array.from(list.children,row=>({
    label:row.querySelector('input').value.trim(),description:row.querySelector('textarea').value.trim()
  }));
}

export async function homepageEditor(isCurrent, onPublished) {
  const [snapshot,response] = await Promise.all([getHomepage(),fetch('./index.html',{cache:'no-cache'})]);
  if (!response.ok) throw new Error('The homepage template could not be loaded.');
  const template = new DOMParser().parseFromString(await response.text(),'text/html');
  const defaults=readDefaults(template);
  if (!isCurrent()) return;
  let revision=snapshot.revision;
  const saved=snapshot.content;
  const form=node('form',null,'admin-editor desk-homepage');
  const state=node('span','My homepage is up to date');
  state.setAttribute('role','status');
  const save=node('button','Publish homepage','button button--primary');
  save.type='submit'; save.disabled=true;
  form.addEventListener('input',()=>{form.dataset.dirty='true';save.disabled=false;state.textContent='I have unpublished changes';});
  for (const section of sections) {
    const panel = group(section.title);
    panel.open = section===sections[0];
    const controls=[];
    for(const [key,title,,attribute] of section.fields) {
      const url=key.endsWith('Url');
      const fallback=url ? new URL(defaults.fields[key],location.href).href : defaults.fields[key];
      const label=node('label',title);
      const control=node(url||attribute==='alt'||key==='availability'?'input':'textarea');
      control.name=key;control.required=true;control.maxLength=attribute==='json'?4000:1200;
      if(attribute==='json'){
        control.rows=8;
        control.addEventListener('input',()=>{
          try{
            const result=JSON.parse(control.value);
            if(!result||Array.isArray(result)||typeof result!=='object')throw Error();
            control.setCustomValidity('');
          }catch{control.setCustomValidity('Enter a valid JSON object.');}
        });
      }
      if(url) control.type='url';
      control.value=saved.fields[key]??fallback;
      if(attribute==='json') control.value=JSON.stringify(JSON.parse(control.value),null,2);
      label.append(control);panel.append(label);
      if(url) panel.append(assetPicker(control,attribute==='href'));
      let preview;
      if(attribute==='src'){
        preview=node('img',null,'desk-image-preview');preview.alt=title+' preview';
        const refresh=()=>{const src=control.value.trim();preview.hidden=true;
          if(src===fallback||/^https:\/\//i.test(src)) preview.src=src;
          else preview.removeAttribute('src');};
        preview.addEventListener('load',()=>{preview.hidden=false;});
        preview.addEventListener('error',()=>{preview.hidden=true;});
        control.addEventListener('change',refresh);refresh();panel.append(preview);
      }
      controls.push([control,fallback]);
    }
    panel.append(action('Restore defaults',()=>{for(const [control,value] of controls){
      control.value=value;control.setCustomValidity('');control.dispatchEvent(new Event('change'));
    }form.dispatchEvent(new Event('input'));}));
    form.append(panel);
  }
  const readSkills=editList(form,'Skills cards',saved.skills.length?saved.skills:defaults.skills,defaults.skills);
  const readStack=editList(form,'Technology stack',saved.stack.length?saved.stack:defaults.stack,defaults.stack);
  const footer=node('div',null,'desk-publish');footer.append(state,save);form.append(footer);
  form.addEventListener('invalid',event=>{const part=event.target.closest('details');if(part)part.open=true;},true);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const fields={};
    for(const section of sections) for(const [key] of section.fields){
      const value=form.elements.namedItem(key).value.trim();
      const fallback=key.endsWith('Url')?new URL(defaults.fields[key],location.href).href:defaults.fields[key];
      if(value!==fallback)fields[key]=value;
    }
    const skills=readSkills(), stack=readStack();
    const payload={fields,skills:JSON.stringify(skills)===JSON.stringify(defaults.skills)?[]:skills,
      stack:JSON.stringify(stack)===JSON.stringify(defaults.stack)?[]:stack};
    save.disabled=true;
    form.inert=true;save.textContent='Publishing…';
    try{
      const result=await saveHomepage({revision,content:payload});
      revision=result.revision;
      delete form.dataset.dirty;state.textContent='Homepage published.';
      onPublished();
    }catch(e){state.textContent=e.message;save.disabled=false;}
    finally{form.inert=false;save.textContent='Publish homepage';}
  });
  document.getElementById('admin-collection').append(form);
}

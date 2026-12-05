export function confirmWorkspace(title, detail, accept) {
  const dialog = document.getElementById('workspace-confirm');
  if (dialog.open) return Promise.resolve(false);
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-detail').textContent = detail;
  document.getElementById('confirm-accept').textContent = accept;
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='accept'),{once:true});
    dialog.showModal();
  });
}

export function workspaceNavigation(goTo) {
  const get=id=>document.getElementById(id);
  const drawer=get('workspace-drawer'), menu=get('workspace-menu'), nav=get('workspace-navigation');
  const finder=get('workspace-command'), find=get('workspace-find'), input=get('command-input');
  const sections=Array.from(nav.querySelectorAll('[data-tab]'));
  const narrow=matchMedia('(max-width:820px)');
  const closeDrawer=()=>{if(drawer.open)drawer.close();};
  const closeFinder=()=>{if(finder.open)finder.close();};
  menu.addEventListener('click',()=>{
    get('drawer-dock').append(nav);
    drawer.showModal();menu.setAttribute('aria-expanded','true');
    nav.querySelector('[aria-current="page"]')?.focus();
  });
  drawer.addEventListener('close',()=>{
    get('nav-dock').append(nav);menu.setAttribute('aria-expanded','false');
  });
  narrow.addEventListener('change',()=>{if(!narrow.matches)closeDrawer();});
  function openSection(tab){
    closeDrawer();closeFinder();goTo(tab);
  }
  sections.forEach(link=>link.addEventListener('click',()=>openSection(link.dataset.tab)));
  for(const dialog of [drawer,finder]){
    dialog.querySelector('[data-dismiss]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const rect=dialog.getBoundingClientRect();
      if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();
    });
  }
  const results=get('section-results');
  function filter(){
    const term=input.value.toLowerCase().trim();
    const matches=sections.filter(link=>link.textContent.toLowerCase().includes(term));
    results.replaceChildren(...matches.map(link=>{
      const choice=document.createElement('button');
      choice.type='button';choice.textContent=link.textContent;
      choice.addEventListener('click',()=>openSection(link.dataset.tab));
      return choice;
    }));
    if(!matches.length)results.textContent='No matching sections.';
  }
  function openFinder(){
    if(get('dashboard-panel').hidden||finder.open)return;
    closeDrawer();input.value='';filter();finder.showModal();input.focus();
  }
  if(/mac|iphone|ipad/i.test(navigator.platform))find.querySelector('kbd').textContent='⌘ K';
  find.addEventListener('click',openFinder);
  input.addEventListener('input',filter);
  finder.addEventListener('keydown',e=>{
    const buttons=Array.from(results.querySelectorAll('button'));
    if(e.key==='Enter'&&e.target===input&&buttons.length){e.preventDefault();buttons[0].click();}
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&buttons.length){
      e.preventDefault();const i=buttons.indexOf(document.activeElement);
      buttons[e.key==='ArrowDown'?(i+1)%buttons.length:(i<=0?buttons.length-1:i-1)].focus();
    }
  });
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!get('dashboard-panel').hidden){e.preventDefault();openFinder();}
  });
  get('show-password').addEventListener('click',event=>{
    const button=event.currentTarget, password=get('admin-pass');
    const visible=password.type==='password';
    password.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';
    button.setAttribute('aria-pressed',String(visible));
  });
  return signedIn=>{
    menu.hidden=!signedIn;find.hidden=!signedIn;
    closeDrawer();closeFinder();
    if(!signedIn){
      get('admin-pass').type='password';
      get('show-password').textContent='Show';
      get('show-password').setAttribute('aria-pressed','false');
    }
  };
}

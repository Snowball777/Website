import {validateEnquiry} from './enquiry.js';

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const stickyHeader = document.querySelector('.reference-header');
let headerFrame = 0;
function updateHeader() {
  headerFrame = 0;
  stickyHeader?.classList.toggle('is-scrolled',scrollY > 25);
  const distance = document.documentElement.scrollHeight - innerHeight;
  const progress = distance > 0 ? Math.min(1,Math.max(0,scrollY/distance)) : 0;
  document.querySelector('.scroll-progress').style.transform = `scaleX(${progress})`;
}
addEventListener('scroll',() => {
  if (!headerFrame) headerFrame = requestAnimationFrame(updateHeader);
},{passive:true});
updateHeader();
addEventListener('resize',updateHeader,{passive:true});

const desktopToggles = [...document.querySelectorAll('.reference-nav-toggle')];
function toggleDesktopMenu(button,open) {
  button.setAttribute('aria-expanded',String(open));
  document.getElementById(button.getAttribute('aria-controls')).toggleAttribute('data-open',open);
}
desktopToggles.forEach(button => {
  button.addEventListener('click',() => {
    const open = button.getAttribute('aria-expanded') === 'false';
    desktopToggles.forEach(item => toggleDesktopMenu(item,item===button && open));
  });
});
stickyHeader?.addEventListener('focusout',event => {
  if (!event.relatedTarget) return;
  desktopToggles.filter(button => !button.parentElement.contains(event.relatedTarget)).forEach(button => toggleDesktopMenu(button,false));
});
document.addEventListener('click',event => {
  desktopToggles.filter(button => !button.parentElement.contains(event.target)).forEach(button => toggleDesktopMenu(button,false));
});
document.addEventListener('keydown',event => {
  if (event.key !== 'Escape') return;
  const current = desktopToggles.find(button => button.getAttribute('aria-expanded') === 'true');
  if (!current) return;
  toggleDesktopMenu(current,false);
  current.focus();
});

const menu = document.querySelector('.mobile-menu');
const menuTrigger = document.querySelector('[data-menu-open]');
if (menu && menuTrigger) {
  const closeMenu = menu.querySelector('[data-menu-close]');
  const mobileToggles = [...menu.querySelectorAll('[data-mobile-toggle]')];
  mobileToggles.forEach(button => button.addEventListener('click',() => {
    const open = button.getAttribute('aria-expanded') === 'false';
    mobileToggles.forEach(toggle => {
      const expanded = toggle === button && open;
      toggle.setAttribute('aria-expanded',String(expanded));
      document.getElementById(toggle.getAttribute('aria-controls')).hidden = !expanded;
    });
  }));
  menuTrigger.addEventListener('click',() => {
    menu.showModal();
    menuTrigger.setAttribute('aria-expanded','true');
    closeMenu.focus();
  });
  closeMenu.addEventListener('click',() => menu.close());
  menu.addEventListener('click',event => {
    if (event.target === menu || event.target.closest('a')) menu.close();
  });
  menu.addEventListener('close',() => menuTrigger.setAttribute('aria-expanded','false'));
  matchMedia('(min-width: 1280px)').addEventListener('change',event => {
    if (event.matches && menu.open) menu.close();
  });
}

document.addEventListener('click',event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target.closest('a[href^="#"]');
  const hash = anchor?.getAttribute('href');
  const target = hash && document.getElementById(hash.slice(1));
  if (!target || motion.matches) return;
  event.preventDefault();
  if (location.hash !== hash) history.pushState(null,'',hash);
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:anchor.matches('.assembly-skip') ? 'instant' : 'smooth'});
});

if (!motion.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach(entry => {
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  });
  document.querySelectorAll('[data-reveal]').forEach(section => {
    if (section.getBoundingClientRect().top > innerHeight + 16) {
      section.classList.add('will-reveal');
      observer.observe(section);
    }
  });
}

if ('IntersectionObserver' in window) {
  const decorationObserver = new IntersectionObserver(entries => {
    entries.forEach(({target,isIntersecting}) => target.toggleAttribute('data-in-view',isIntersecting));
  });
  document.querySelectorAll('[data-motion]').forEach((node,i) => {
    if (node.dataset.motion === 'ring') {
      node.style.setProperty('--motion-duration',`${[56,68,74][i%3]}s`);
      if (i%2) node.style.setProperty('--motion-direction','reverse');
    }
    if (node.dataset.motion === 'particles') [...node.children].forEach((particle,i) => {
      particle.style.setProperty('--motion-duration',`${6+(i%5)*1.5}s`);
      particle.style.animationDelay = `${(i%7)*.6}s`;
    });
    // The scanning line starts off screen, so observe its containing rail.
    const area = node.dataset.motion === 'scan' ? node.parentElement : node;
    if (area!==node) area.setAttribute('data-motion','scan-rail');
    decorationObserver.observe(area);
  });
}

const cursorGlow = document.querySelector('.cursor-glow');
if (cursorGlow) {
  let glowFrame = 0;
  const cursorMotion = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)');
  addEventListener('pointermove',event => {
    if (!cursorMotion.matches || glowFrame) return;
    glowFrame = requestAnimationFrame(() => {
      glowFrame = 0;
      cursorGlow.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0) translate(-50%,-50%)`;
      cursorGlow.toggleAttribute('data-active', event.target instanceof Element && !event.target.closest('#assembly,dialog'));
    });
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',() => cursorGlow.removeAttribute('data-active'));
}

const movingText = document.querySelector('[data-marquee]');
if (movingText && 'IntersectionObserver' in window) {
  const toggle = movingText.querySelector('button');
  toggle.hidden = false;
  new IntersectionObserver(([entry]) => {
    movingText.toggleAttribute('data-in-view',entry.isIntersecting);
  }).observe(movingText);
  toggle.addEventListener('click',() => {
    const paused = movingText.toggleAttribute('data-paused');
    toggle.setAttribute('aria-pressed',String(paused));
  });
}

const gallery = document.querySelector('.product-gallery');
if (gallery) {
  const image = gallery.querySelector('img');
  const caption = gallery.querySelector('p');
  const close = gallery.querySelector('[data-gallery-close]');
  document.querySelectorAll('[data-gallery]').forEach(button => button.addEventListener('click',() => {
    const source = button.querySelector('img');
    image.src = source.currentSrc || source.src;
    image.alt = source.alt;
    caption.textContent = source.alt;
    gallery.showModal();
    close.focus();
  }));
  close.addEventListener('click',() => gallery.close());
  gallery.addEventListener('click',event => {
    if (event.target === gallery) gallery.close();
  });
}

const specialities = document.querySelector('[data-specialities]');
if (specialities) {
  const buttons = [...specialities.querySelectorAll('[data-speciality]')];
  const image = specialities.querySelector('[data-speciality-image]');
  const caption = specialities.querySelector('[data-speciality-caption]');
  const count = specialities.querySelector('[data-speciality-count]');
  let requested = 0;
  buttons.forEach((button,index) => button.addEventListener('click',async () => {
    const selection = ++requested;
    const next = new Image();
    next.src = button.dataset.image;
    try { await next.decode(); }
    catch { return; }
    if (selection !== requested) return;
    buttons.forEach((item,i) => item.setAttribute('aria-pressed',String(i===index)));
    image.src = next.src;
    image.alt = button.dataset.title;
    caption.textContent = button.dataset.title;
    count.textContent = `${String(index+1).padStart(2,'0')} / ${String(buttons.length).padStart(2,'0')}`;
    if (!motion.matches && typeof image.animate === 'function') {
      image.getAnimations().forEach(effect => effect.cancel());
      image.animate([{opacity:0,transform:'scale(1.08)'},{opacity:1,transform:'scale(1)'}],{
        duration:700,easing:'ease-out'
      });
    }
  }));
}

const assembly = document.querySelector('[data-assembly]');
if (assembly && 'IntersectionObserver' in window) {
  const chapters = [
    [.10,'Engineering blueprint','Start with a wireframe view of the basic valve geometry and where each component fits.','Isometric view'],
    [.24,'Precision valve body','The body forms the housing that brings the moving parts and flow path together.','Cast housing'],
    [.37,'PTFE / PFA lining','The lining sits inside the body to separate the process medium from the housing.','Flow path'],
    [.50,'Flanged end connections','The flanges align the valve with the adjoining pipework.','Connection faces'],
    [.62,'Bolting & sealing','Fasteners and gaskets bring the mating faces together.','Sealing surfaces'],
    [.74,'Bonnet & stem','The stem links the operating mechanism to the internal valve assembly.','Stem assembly'],
    [.86,'Manual actuation','The handwheel completes the mechanism that an operator uses to move the valve.','Handwheel'],
    [1,'Installed & inspected','The assembly is shown in line with the adjoining pipework.','Assembled view']
  ];
  const frameCount = 72;
  const tilesPerSheet = 8;
  const tilesPerRow = 4;
  const stage = assembly.querySelector('[data-assembly-stage]');
  const figure = assembly.querySelector('.assembly-visual');
  const poster = figure.querySelector('img');
  const canvas = figure.querySelector('canvas');
  const paint = canvas.getContext('2d');
  const liveCanvas = figure.querySelector('[data-valve-live]');
  let live, loadingScene = false, unavailable = false;

  function useSequence() {
    unavailable = true;
    live?.dispose();
    live = undefined;
    liveCanvas.hidden = true;
    if (canvas.hidden) poster.hidden = false;
    previousFrame = -1;
    schedule();
  }

  liveCanvas.addEventListener('webglcontextlost',useSequence);

  async function prepareScene() {
    if (live || loadingScene || unavailable || motion.matches) return;
    loadingScene = true;
    try {
      const context = liveCanvas.getContext('webgl2',{alpha:true,antialias:true,
        powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
      if (!context || !assembly.dataset.sceneSrc) {
        useSequence();
        return;
      }
      const {createValveScene} = await import(assembly.dataset.sceneSrc);
      if (!unavailable) live = createValveScene(liveCanvas,context);
    } catch {
      useSequence();
    } finally {
      loadingScene = false;
      schedule();
    }
  }
  const title = assembly.querySelector('[data-assembly-title]');
  const detail = assembly.querySelector('[data-assembly-detail]');
  const label = assembly.querySelector('[data-assembly-label]');
  const number = assembly.querySelector('[data-assembly-number]');
  const percent = assembly.querySelector('[data-assembly-percent]');
  const meter = assembly.querySelector('[data-assembly-meter]');
  const index = [...assembly.querySelectorAll('[data-assembly-index] li')];
  const dots = [...assembly.querySelectorAll('[data-assembly-dots] span')];
  const original = [title.textContent,detail.textContent,label.lastChild.textContent,number.textContent];
  const images = new Map();
  let near = false;
  let animation = 0;
  let previousFrame = -1;
  let previousChapter = -1;
  let previousPercent = -1;

  function schedule() {
    if (near && !animation && assembly.hasAttribute('data-animated')) animation = requestAnimationFrame(update);
  }

  function load(sheet) {
    if (sheet < 0 || sheet >= frameCount/tilesPerSheet || images.has(sheet)) return;
    const img = new Image();
    const entry = {img,ready:false};
    images.set(sheet,entry);
    img.src = `/media/valve-sheet-${sheet}.webp?v=${assembly.dataset.frameVersion}`;
    img.decode().then(() => {
      entry.ready = true;
      if (images.get(sheet) === entry) schedule();
    }).catch(() => {
      // Keep the assembled fallback visible if a sheet cannot load.
      entry.failed = true;
      if (images.get(sheet) === entry) schedule();
    });
  }

  function changeChapter(chapter) {
    const [,heading,copy,tag] = chapters[chapter];
    title.textContent = heading;
    detail.textContent = copy;
    label.lastChild.textContent = tag;
    number.textContent = `Stage ${String(chapter+1).padStart(2,'0')} / 08`;
    index.forEach((item,i) => i===chapter ? item.setAttribute('aria-current','step') : item.removeAttribute('aria-current'));
    dots.forEach((dot,i) => dot.toggleAttribute('data-active',i===chapter));
    assembly.dataset.stage = String(chapter+1);
  }

  function update() {
    animation = 0;
    const distance = Math.max(1,assembly.offsetHeight-stage.offsetHeight);
    const p = Math.min(1,Math.max(0,-assembly.getBoundingClientRect().top/distance));
    const frame = Math.round(p*(frameCount-1));
    const sheet = Math.floor(frame/tilesPerSheet);
    let rendered = false;
    if (live) {
      try { rendered = live.render(p,figure.clientWidth,figure.clientHeight); }
      catch { useSequence(); }
      if (rendered) {
        liveCanvas.hidden = false;
        canvas.hidden = poster.hidden = true;
        assembly.dataset.frame = String(frame);
      } else if (live) useSequence();
    }
    if (!rendered && paint && !loadingScene) {
      load(sheet);
      load(sheet+1);
      load(sheet-1);
      for (const key of images.keys()) if (Math.abs(key-sheet) > 1) images.delete(key);
      const current = images.get(sheet);
      if (current?.failed) {
        canvas.hidden = true;
        poster.hidden = false;
        previousFrame = -1;
      } else if (current?.ready && frame !== previousFrame) {
        const tile = frame%tilesPerSheet;
        const {width,height} = canvas;
        paint.clearRect(0,0,width,height);
        paint.drawImage(current.img,(tile%tilesPerRow)*width,Math.floor(tile/tilesPerRow)*height,width,height,0,0,width,height);
        canvas.hidden = false;
        poster.hidden = true;
        assembly.dataset.frame = String(frame);
        previousFrame = frame;
      }
    }
    const chapter = chapters.findIndex(([end]) => p <= end);
    if (chapter !== previousChapter) {
      changeChapter(chapter);
      if (previousChapter !== -1) title.parentElement.animate?.(
        [{opacity:.2,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:350,easing:'ease-out'}
      );
      previousChapter = chapter;
    }
    const amount = Math.round(p*100);
    if (amount !== previousPercent) {
      percent.textContent = `${String(amount).padStart(3,'0')}% assembled`;
      meter.style.width = amount+'%';
      previousPercent = amount;
    }
  }

  function configureMotion() {
    const running = !motion.matches;
    assembly.toggleAttribute('data-animated',running);
    if (running) {
      if (near) prepareScene();
      schedule();
    }
    else {
      if (animation) cancelAnimationFrame(animation);
      animation = 0;
      previousFrame = previousPercent = previousChapter = -1;
      images.clear();
      liveCanvas.hidden = true;
      canvas.hidden = true;
      poster.hidden = false;
      delete assembly.dataset.frame;
      delete assembly.dataset.stage;
      [title.textContent,detail.textContent,label.lastChild.textContent,number.textContent] = original;
      percent.textContent = '100% assembled';
      meter.style.width = '100%';
      index.forEach(item => item.removeAttribute('aria-current'));
      dots.forEach(dot => dot.removeAttribute('data-active'));
    }
  }

  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) prepareScene();
    schedule();
  },{rootMargin:'600px 0px'}).observe(assembly);
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule,{passive:true});
  motion.addEventListener('change',configureMotion);
  configureMotion();
}
const form = document.querySelector('.contact-form');
if (form) {
  const params = new URLSearchParams(location.search);
  const feedback = form.querySelector('.form-feedback');
  const confirmation = document.querySelector('.enquiry-confirmation');
  const confirmationTitle = confirmation.querySelector('[data-confirmation-title]');
  const confirmationText = confirmation.querySelector('[data-confirmation-message]');
  const submit = form.querySelector('button[type=submit]');
  const subject = form.elements.namedItem('subject');
  const industry = form.elements.namedItem('industry');
  const selectedIndustry = params.get('industry');
  if (params.has('subject')) subject.value = params.get('subject').slice(0,subject.maxLength);
  if ([...industry.options].some(option => option.value === selectedIndustry)) industry.value = selectedIndustry;

  form.noValidate = true;
  const picker = document.createElement('div');
  picker.className = 'industry-picker';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'industry-trigger contact-industry h-12 w-full rounded-sm border border-border bg-background px-4 text-base md:text-sm';
  trigger.id = 'enquiry-industry-picker';
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls','enquiry-industry-options');
  const industryLabel = industry.labels[0];
  industryLabel.id = 'enquiry-industry-label';
  industryLabel.htmlFor = trigger.id;
  trigger.setAttribute('aria-labelledby','enquiry-industry-label enquiry-industry-value');
  trigger.setAttribute('aria-describedby','enquiry-industry-error');
  const triggerText = document.createElement('span');
  triggerText.id = 'enquiry-industry-value';
  trigger.append(triggerText);
  const list = document.createElement('ul');
  list.id = 'enquiry-industry-options';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-labelledby',industryLabel.id);
  list.hidden = true;

  const options = [...industry.options].filter(option => option.value).map(option => {
    const item = document.createElement('li');
    item.setAttribute('role','option');
    item.tabIndex = -1;
    item.textContent = option.textContent;
    item.dataset.value = option.value;
    item.addEventListener('click',() => choose(item));
    list.append(item);
    return item;
  });
  picker.append(trigger,list);
  industry.before(picker);
  industry.hidden = true;
  function updateIndustry() {
    triggerText.textContent = industry.selectedOptions[0]?.textContent || 'Select your industry';
    trigger.toggleAttribute('data-placeholder',!industry.value);
    options.forEach(item => item.setAttribute('aria-selected',String(item.dataset.value===industry.value)));
  }
  function togglePicker(open,focus = false) {
    list.hidden = !open;
    trigger.setAttribute('aria-expanded',String(open));
    if (open) {
      const bottom = trigger.getBoundingClientRect().bottom;
      picker.toggleAttribute('data-above',innerHeight-bottom<120 && bottom>250);
      (options.find(item => item.dataset.value===industry.value) ?? options[0]).focus();
    } else if (focus) trigger.focus();
  }
  function choose(item) {
    industry.value = item.dataset.value;
    updateIndustry();
    industry.dispatchEvent(new Event('input',{bubbles:true}));
    togglePicker(false,true);
  }
  trigger.addEventListener('click',() => togglePicker(list.hidden));
  trigger.addEventListener('keydown',event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      togglePicker(true);
    }
  });
  list.addEventListener('keydown',event => {
    const at = options.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      togglePicker(false,true);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (at >= 0) choose(options[at]);
    } else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      const offset = event.key === 'ArrowDown' ? 1 : -1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length-1 : Math.max(0,Math.min(options.length-1,at+offset));
      options[next].focus();
    }
  });
  picker.addEventListener('focusout',event => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) togglePicker(false);
  });
  document.addEventListener('pointerdown',event => {
    if (!picker.contains(event.target)) togglePicker(false);
  });
  updateIndustry();

  const fieldErrors = [...form.querySelectorAll('[data-enquiry-error]')].map(message => [
    message.id.slice('enquiry-'.length,-'-error'.length),message
  ]);
  const controlFor = field => field === 'industry' ? trigger : form.elements.namedItem(field);
  function renderErrors(errors,focus = false) {
    fieldErrors.forEach(([field,node]) => {
      const text = errors[field] || '';
      const input = controlFor(field);
      node.textContent = text;
      node.hidden = !text;
      input.setAttribute('aria-invalid',String(Boolean(text)));
      input.closest('[data-slot="form-item"]')?.querySelector('label')?.setAttribute('data-error',String(Boolean(text)));
    });
    const firstField = fieldErrors.find(([field]) => errors[field]);
    if (focus && firstField) controlFor(firstField[0]).focus();
    return Boolean(firstField);
  }
  function report(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  let tried = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = new FormData(form);
    const {errors} = validateEnquiry(data);
    tried = true;
    report('');
    if (renderErrors(errors,true)) return;
    submit.disabled = true;
    form.setAttribute('aria-busy','true');
    try {
      const response = await fetch(form.action,{
        method:'POST',
        headers:{Accept:'application/json'},
        body:new URLSearchParams(data)
      });
      const result = await response.json();
      if (response.ok && result.mode === 'received') {
        confirmationTitle.textContent = 'Thank you.';
        confirmationText.textContent = 'Your enquiry has been received. A member of the BLTES Group team will be in touch to discuss your requirements.';
        form.hidden = true;
        confirmation.hidden = false;
        confirmation.scrollIntoView({block:'start',behavior:'instant'});
        confirmationTitle.focus({preventScroll:true});
      } else if (result.errors && renderErrors(result.errors,true)) {
        report('');
      } else {
        report(result.message);
      }
    } catch {
      report('We could not save your enquiry. Please try again.');
    } finally {
      submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
  form.addEventListener('input',() => {
    if (tried) renderErrors(validateEnquiry(new FormData(form)).errors);
    report('');
  });
  confirmation.querySelector('[data-another-enquiry]').addEventListener('click',() => {
    form.reset();
    updateIndustry();
    tried = false;
    renderErrors({});
    confirmation.hidden = true;
    form.hidden = false;
    form.elements.namedItem('name').focus();
  });
}

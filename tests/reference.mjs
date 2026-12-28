// Functions run inside an offline, sandboxed reference browser. The input
// is parsed as inert HTML, never interpolated into executable JavaScript.
export function extractLinks(input) {
  const d = new DOMParser().parseFromString(input, 'text/html');
  return Array.from(d.querySelectorAll('a[href]'), el => ({
    href: el.getAttribute('href'), text: el.textContent
  }));
}

// Independent implementation of the documented snapshot policy on a real
// DOM. This is intentionally a projection, not a browser accessibility tree.
export function extractSnapshot(input) {
  const d = new DOMParser().parseFromString(input, 'text/html');
  const get = (el, key) => el?.getAttribute(key) ?? '';
  const norm = s => s.replace(/[\t \r\n\f]+/g,' ').replace(/^ | $/g,'');
  const content = new Map(), ids = new Map(), labels = new Map();
  const elements = [...d.querySelectorAll('*')];
  const blocks = new Set(('address article aside blockquote br caption dd details dialog div dl dt '
    + 'fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr legend li main '
    + 'menu nav ol option p pre section summary table td th tr ul').split(' '));
  function visit(e) {
    if (e.nodeType === Node.TEXT_NODE) return e.data;
    if (e.nodeType !== Node.ELEMENT_NODE || e.matches('script,style,template,iframe,noembed,'
      + 'noframes,head,title,datalist,[hidden],[aria-hidden=true i],input[type=hidden]')) return '';
    if (e.id && !ids.has(e.id)) ids.set(e.id,e);
    if (e.localName === 'label' && e.htmlFor && !labels.has(e.htmlFor)) labels.set(e.htmlFor,e);
    const inner = e.localName === 'img' ? get(e,'alt') : [...e.childNodes].map(visit).join('');
    content.set(e,norm(inner));
    return blocks.has(e.localName) ? ' '+inner+' ' : inner;
  }
  const text = d.body?.localName === 'body' ? norm(visit(d.body)) : '';
  function roleOf(el) {
    const role = norm(get(el,'role')).split(' ')[0];
    if (role) return role.toLowerCase();
    if (el.matches('h1,h2,h3,h4,h5,h6')) return 'heading';
    if (el.matches('a[href],area[href]') || (el.localName==='a' && el.hasAttribute('xlink:href'))) return 'link';
    if (el.matches('button,summary')) return 'button';
    if (el.matches('img')) return 'img';
    if (el.matches('select')) return el.multiple || el.size > 1 ? 'listbox' : 'combobox';
    if (el.matches('textarea')) return 'textbox';
    if (el.matches('input')) {
      if (['button','submit','reset','image'].includes(el.type)) return 'button';
      if (['checkbox','radio'].includes(el.type)) return el.type;
      if (el.type==='search') return 'searchbox';
      if (el.type==='number') return 'spinbutton';
      if (el.type==='range') return 'slider';
      return 'textbox';
    }
    return '';
  }
  function nameOf(el) {
    const referenced = norm(get(el,'aria-labelledby')).split(' ').map(k => content.get(ids.get(k))).filter(Boolean);
    if (referenced.length) return referenced.join(' ');
    const aria = norm(get(el,'aria-label'));
    if (aria) return aria;
    if (el.matches('input,button,select,textarea')) {
      const label = labels.get(el.id) || el.closest('label:not([for])');
      if (label) return content.get(label);
    }
    if (el.matches('img[alt],area[alt],input[type=image][alt]')) return norm(get(el,'alt'));
    if (!el.matches('input,select,textarea') && content.get(el)) return content.get(el);
    return norm(el.getAttribute('title') ?? get(el,'placeholder'));
  }
  const items = [];
  for (const [i,el] of elements.entries()) {
    if (!content.has(el)) continue;
    const tag = el.localName, role = roleOf(el);
    if (!role || role === 'none' || role === 'presentation') continue;
    const url = el.matches('a,area') ? el.getAttribute('href') ?? get(el,'xlink:href')
      : tag === 'img' ? get(el,'src') : '';
    items.push({id:i+1,tag,role,name:nameOf(el),url});
  }
  return {
    title: norm(elements.find(e=>e instanceof HTMLTitleElement)?.textContent ?? ''),
    lang: d.documentElement.lang,
    base: get(d.querySelector('base[href]'),'href'),
    canonical: get(d.querySelector('link[rel~=canonical i][href]'),'href'),
    description: norm(get(d.querySelector('meta[name=description i]'),'content')),
    text, items,
    scripts: !!d.querySelector('script'),
    styles: !!d.querySelector('style,[style],link[rel~=stylesheet i]'),
    frames: !!d.querySelector('iframe,frame'),
    foreign: !!d.querySelector('svg,math')
  };
}

// Fixed-length rotating variants ensure that a stale response cannot pass.
export function fixture(count, variant) {
  const birds = ['heron', 'finch', 'stork', 'egret', 'swift', 'crane', 'quail', 'raven'];
  const heading = birds[variant];
  const parts = ['<!doctype html><html lang="en"><title>Bird atlas ',heading,
    '</title><meta name="description" content="Marsh &amp; meadow"><body><main><h1>Birds</h1>'];
  for (let i=0; i<count; i++) {
    const key = String(i).padStart(5,'0');
    const name = birds[(i + variant) % birds.length];
    parts.push('<article class="entry" id="r',key,'"><h2>',name,' ',key,
      '</h2><p>Marsh &amp; meadow. A <em>short</em> observation.</p>',
      '<a href="/birds/',name,'/',key,'?q=1&amp;tab=map">View <b>',name,'</b> ',key,
      '</a><span hidden>omitted</span></article>');
  }
  parts.push('</main><footer><a href="/index">Index</a></footer></body></html>');
  return parts.join('');
}

// Used ONLY with the script-free local fixture above. Direct innerText
// needs a live document. Use the HTML parser once and ask Chrome itself.
export function readGeneratedText(html) {
  document.open();
  document.write(html);
  document.close();
  return document.body.innerText;
}

// Like reader session, hold one parsed document. Compute stable element
// IDs once at load time. The query goes through the browser's own engine.
export function makeLookup() {
  let doc, ids;
  return input => {
    if (!doc) {
      doc = new DOMParser().parseFromString(input, 'text/html');
      const nodes = doc.querySelectorAll('*');
      ids = new WeakMap();
      nodes.forEach((element,i)=>ids.set(element,i+1));
      return {elements:nodes.length};
    }
    const match = doc.querySelector(input);
    return match ? ids.get(match) : 0;
  };
}

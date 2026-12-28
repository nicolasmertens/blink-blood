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

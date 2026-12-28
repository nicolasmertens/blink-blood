// Compare element namespaces and ordered children rather than just aggregate
// textContent. Coalesce text across comment/doctype nodes absent in this API.
export function contentProjection(cases) {
  function one({input,context}) {
    const d = new DOMParser().parseFromString(context ? '<!doctype html>' : input,'text/html');
    let root = d;
    if (context) {
      const [group,tag] = context.split(' ');
      const el = tag ? d.createElementNS(group==='svg' ? 'http://www.w3.org/2000/svg'
        : 'http://www.w3.org/1998/Math/MathML', tag) : d.createElement(group);
      el.innerHTML = input;
      root = context === 'template' ? el.content : el;
    }
    const nodes = [...root.querySelectorAll('*')];
    const ids = new Map(nodes.map((el,i)=>[el,i+1]));
    function children(el) {
      const result = [];
      for (const child of el.childNodes) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          result.push({id:ids.get(child),text:''});
        } else if (child.nodeType === Node.TEXT_NODE && child.data) {
          if (result.at(-1)?.id===0) result.at(-1).text += child.data;
          else result.push({id:0,text:child.data});
        }
      }
      return result;
    }
    return {children:children(root),elements:nodes.map(el=>({
      tag:el.localName,ns:el.namespaceURI,
      attributes:[...el.attributes].map(a=>({name:a.name,value:a.value})),children:children(el)
    }))};
  }
  return cases.map(one);
}

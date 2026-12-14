/* Minimal local renderer for the desktop design screens (originally made on a design canvas).
   Each component is a template plus a small logic class: renderVals() returns the values the template binds
   with {{ path }}, and setState() re-renders it. The build step (design/tools/build_desktop.py) turns
   <sc-for>, <sc-if> and <dc-import> into <template data-for|data-if|data-import> so they parse anywhere,
   including inside tables. Works from file:// with no fetch. */
(function () {
  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    renderVals() { return {}; }
    setState(patch) {
      Object.assign(this.state, typeof patch === 'function' ? patch(this.state, this.props) : patch);
      if (this._update) this._update();
    }
  }

  const defs = {};
  // True while a component swaps its DOM; events fired by that (such as blur on a removed input) are ignored.
  let busy = false;
  const helmets = new Set();
  const ONE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  const ANY = /\{\{\s*([^}]*?)\s*\}\}/g;
  const BOOL = new Set(['checked', 'disabled', 'open', 'selected', 'hidden', 'required', 'readonly', 'multiple']);
  const EVENTS = { onclick: 'click', onchange: 'input', oninput: 'input', onblur: 'blur', onfocus: 'focus', onkeydown: 'keydown', onsubmit: 'submit' };

  function lookup(scope, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
  }
  const value = (str, scope) => {
    const m = str.match(ONE);
    return m ? lookup(scope, m[1]) : str.replace(ANY, (_, p) => { const v = lookup(scope, p); return v == null ? '' : String(v); });
  };
  const truthy = (v) => !(v === false || v == null || v === 'false' || v === '' || v === 0);

  function build(src, scope) {
    const out = document.createDocumentFragment();
    for (const n of src.childNodes) for (const x of node(n, scope)) out.appendChild(x);
    return out;
  }

  function node(n, scope) {
    if (n.nodeType === 3) return [document.createTextNode(n.data.indexOf('{{') < 0 ? n.data : value(n.data, scope))];
    if (n.nodeType !== 1) return [];
    if (n.localName === 'template') {
      if (n.hasAttribute('data-for')) {
        const list = value(n.getAttribute('list'), scope) || [];
        const as = n.getAttribute('as');
        const res = [];
        Array.from(list).forEach((item) => { res.push(...build(n.content, Object.assign(Object.create(scope), { [as]: item })).childNodes); });
        return res;
      }
      if (n.hasAttribute('data-if')) return truthy(value(n.getAttribute('value'), scope)) ? [...build(n.content, scope).childNodes] : [];
      if (n.hasAttribute('data-import')) {
        const props = {};
        for (const a of n.attributes) {
          if (a.name === 'data-import' || a.name === 'name' || a.name.startsWith('hint-')) continue;
          props[a.name] = value(a.value, scope);
        }
        return [...component(n.getAttribute('name'), props).childNodes];
      }
    }
    const el = n.cloneNode(false);
    for (const a of Array.from(n.attributes)) {
      const name = a.name;
      if (EVENTS[name]) {
        el.removeAttribute(name);
        const fn = value(a.value, scope);
        if (typeof fn === 'function') el.addEventListener(EVENTS[name], (e) => { if (!busy) fn(e); });
        continue;
      }
      if (name === 'defaultvalue') { el.removeAttribute(name); const v = value(a.value, scope); el.setAttribute('value', v == null ? '' : v); continue; }
      if (name === 'defaultchecked' || BOOL.has(name)) {
        el.removeAttribute(name);
        if (truthy(value(a.value, scope)) || a.value === '') el.setAttribute(name === 'defaultchecked' ? 'checked' : name, '');
        continue;
      }
      if (a.value.indexOf('{{') >= 0) { const v = value(a.value, scope); el.setAttribute(name, v == null ? '' : String(v)); }
    }
    if (n.localName !== 'template') el.appendChild(build(n, scope));
    return [el];
  }

  // Remember which input had focus (by position inside the component) so typing survives a re-render.
  function pathOf(root, el) { const p = []; while (el && el !== root) { p.unshift(Array.prototype.indexOf.call(el.parentNode.childNodes, el)); el = el.parentNode; } return el === root ? p : null; }

  function component(name, props) {
    const d = defs[name];
    if (!d) { console.error('Missing component ' + name); return document.createDocumentFragment(); }
    if (!helmets.has(name)) { helmets.add(name); document.head.insertAdjacentHTML('beforeend', d.helmet); }
    const merged = Object.assign({}, d.props, props);
    const inst = new d.Cls(merged);
    inst.props = Object.assign({}, merged, inst.props);
    const tpl = document.createElement('template');
    tpl.innerHTML = d.template;
    const start = document.createComment(name), end = document.createComment('/' + name);
    inst._update = () => {
      const box = document.createElement('div'), parent = start.parentNode;
      let focus = null, a = document.activeElement;
      for (let x = start.nextSibling, i = 0; x && x !== end; x = x.nextSibling, i++) {
        if (x === a || (x.contains && x.contains(a))) { focus = { i, path: pathOf(x, a) || [], s: a.selectionStart, e: a.selectionEnd }; break; }
      }
      box.appendChild(build(tpl.content, inst.renderVals()));
      const fresh = [...box.childNodes];
      busy = true;
      try {
        while (start.nextSibling && start.nextSibling !== end) parent.removeChild(start.nextSibling);
        fresh.forEach((x) => parent.insertBefore(x, end));
      } finally { busy = false; }
      if (focus) {
        let t = fresh[focus.i];
        for (const k of focus.path) t = t && t.childNodes[k];
        if (t && t.focus) { t.focus({ preventScroll: true }); try { if (focus.s != null) t.setSelectionRange(focus.s, focus.e); } catch (e) { /* not a text field */ } }
      }
    };
    const frag = document.createDocumentFragment();
    frag.appendChild(start);
    frag.appendChild(build(tpl.content, inst.renderVals()));
    frag.appendChild(end);
    return frag;
  }

  window.DCLogic = DCLogic;
  window.DC = {
    def(name, meta, factory) { defs[name] = Object.assign({ Cls: factory(DCLogic) }, meta); },
    mount(name, el, props) { el.replaceWith(component(name, props || {})); }
  };
})();


/*!
 * node-ports.js — 原生 JS + CSS，无依赖，单文件
 * window.mountNodePorts(container, options) → { destroy, setLinked, setCount, setAccent, refresh }
 *
 * 负责：端口 DOM、靠近唤醒、磁吸跟随、发光、拖线
 * 不负责：真实的边（在 onEnd 里自己接 React Flow 的 onConnect）
 *
 * 坐标：onStart / onMove / onEnd 的 x、y 都是 clientX / clientY（屏幕坐标）。
 * container：节点最外层的 DOM（需 overflow: visible，端口会画在节点外面）。
 */
(function (global) {
  'use strict';

  var STYLE_ID = 'np-style';
  var CSS = [
    '.np-layer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible;',
    '  --np-accent:#e0409a;--np-size:20px;--np-text:#e9e9ec;--np-muted:#8d8f96;--np-idle:#8d8f96}',
    '.np-port{position:absolute;display:flex;align-items:center;gap:8px;white-space:nowrap;opacity:0;',
    '  transform:translateY(-50%);transition:opacity .18s ease;pointer-events:none;',
    '  font:600 11px/1 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--np-text)}',
    '.np-port.np-on,.np-port.np-drag,.np-port.np-linked{opacity:1}',
    '.np-count{font-weight:400;color:var(--np-muted)}',
    '.np-dot{position:relative;flex:none;width:var(--np-size);height:var(--np-size);box-sizing:border-box;',
    '  border-radius:50%;border:1.5px dashed var(--np-idle);color:var(--np-idle);display:grid;place-items:center;',
    '  pointer-events:none;touch-action:none;',
    '  transform:translate(var(--dx,0px),var(--dy,0px)) scale(var(--sc,1));',
    '  transition:transform .14s ease-out,border-color .15s,box-shadow .18s,color .15s,background .15s}',
    '.np-dot::before{content:"";position:absolute;inset:-10px;border-radius:50%}',
    '.np-port.np-on .np-dot,.np-port.np-drag .np-dot{pointer-events:auto;cursor:crosshair}',
    '.np-dot svg{width:55%;height:55%}',
    '.np-hot .np-dot,.np-drag .np-dot{--sc:1.18;border-style:solid;border-color:var(--np-accent);color:var(--np-accent);',
    '  background:color-mix(in srgb,var(--np-accent) 16%,transparent);',
    '  box-shadow:0 0 0 3px color-mix(in srgb,var(--np-accent) 22%,transparent),0 0 16px 2px var(--np-accent)}',
    '.np-linked .np-dot{border-style:solid;border-color:var(--np-accent);background:var(--np-accent);color:#fff}',
    '.np-line{position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;overflow:visible}',
    '.np-line path{fill:none;stroke-width:2;stroke-linecap:round;stroke-dasharray:7 6;animation:np-flow .8s linear infinite;',
    '  filter:drop-shadow(0 0 4px var(--np-c))}',
    '.np-line circle{filter:drop-shadow(0 0 5px var(--np-c))}',
    '@keyframes np-flow{to{stroke-dashoffset:-26}}',
    '@media (prefers-reduced-motion:reduce){.np-line path{animation:none}.np-dot,.np-port{transition:none}}'
  ].join('\n');

  var PLUS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>';
  var NS = 'http://www.w3.org/2000/svg';
  var uid = 0;

  function injectCSS() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mountNodePorts(container, opt) {
    injectCSS();
    var o = Object.assign({
      nodeId: '', accent: '#e0409a', accent2: '#a259ff', portSize: 20, ports: [],
      offsetLeft: 43,  // 左侧端口圆心到节点边缘的距离
      offsetRight: 14, // 右侧端口圆心到节点边缘的距离（传 offset 则两侧统一）
      spacing: 65,    // 同侧端口的纵向间距
      wake: 80,       // 节点外多远开始唤醒（px，随缩放换算）
      magnet: 80,     // 多远开始磁吸跟随（px）
      onStart: null, onMove: null, onEnd: null
    }, opt || {});

    function off(side) { return opt && opt.offset != null ? opt.offset : (side === 'left' ? o.offsetLeft : o.offsetRight); }

    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

    var layer = document.createElement('div');
    layer.className = 'np-layer nodrag nopan nowheel';
    layer.setAttribute('data-node-id', o.nodeId);
    container.appendChild(layer);

    var items = [], last = null, raf = 0, dragging = null, line = null;

    function applyTheme() {
      layer.style.setProperty('--np-accent', o.accent);
      layer.style.setProperty('--np-size', o.portSize + 'px');
    }

    function span(cls, text) {
      var e = document.createElement('span');
      e.className = cls;
      e.textContent = text;
      return e;
    }

    function build() {
      layer.innerHTML = '';
      items = [];
      var cnt = { left: 0, right: 0 }, tot = { left: 0, right: 0 };
      o.ports.forEach(function (p) { tot[p.side === 'right' ? 'right' : 'left']++; });
      o.ports.forEach(function (p) {
        var side = p.side === 'right' ? 'right' : 'left';
        var el = document.createElement('div');
        el.className = 'np-port np-' + side;
        el.style[side === 'left' ? 'right' : 'left'] = 'calc(100% + ' + (off(side) - o.portSize / 2) + 'px)';
        var dot = document.createElement('span');
        dot.className = 'np-dot nodrag nopan';
        var plus = p.label === '+';
        if (plus) dot.innerHTML = PLUS;
        var lab = (!plus && p.label) ? span('np-label', p.label) : null;
        var cn = (!plus && p.count) ? span('np-count', p.count) : null;
        if (side === 'left') { lab && el.appendChild(lab); cn && el.appendChild(cn); el.appendChild(dot); }
        else { el.appendChild(dot); lab && el.appendChild(lab); cn && el.appendChild(cn); }
        layer.appendChild(el);
        var it = { def: p, side: side, idx: cnt[side]++, n: tot[side], el: el, dot: dot, cn: cn,
                   linked: false, drag: false, lx: 0, ly: 0 };
        dot.addEventListener('pointerdown', function (e) { startDrag(it, e); });
        items.push(it);
      });
      applyTheme();
    }

    function tog(el, cls, on) { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }

    function update() {
      raf = 0;
      var W = container.offsetWidth, H = container.offsetHeight;
      var r = container.getBoundingClientRect();
      if (!W || !r.width) return;
      var s = r.width / W;

      items.forEach(function (it) {
        it.lx = it.side === 'left' ? -off('left') : W + off('right');
        it.ly = H / 2 + (it.idx - (it.n - 1) / 2) * o.spacing;
        it.el.style.top = it.ly + 'px';
      });

      var px = last ? last.x : -1e5, py = last ? last.y : -1e5;
      var wk = o.wake * s, mid = r.left + r.width / 2;
      var inY = py >= r.top - 40 * s && py <= r.bottom + 40 * s;
      var sideOn = {
        left: inY && px >= r.left - wk && px <= mid,
        right: inY && px <= r.right + wk && px > mid
      };

      items.forEach(function (it) {
        var on = !!sideOn[it.side] && !dragging;
        var cx = r.left + it.lx * s, cy = r.top + it.ly * s;
        var vx = px - cx, vy = py - cy, d = Math.sqrt(vx * vx + vy * vy);
        var R = o.magnet * s, hot = false, dx = 0, dy = 0;
        if (on && d < R) {
          hot = d < R * 0.8;
          var k = 0.45, mx = vx * k, my = vy * k, lim = 26 * s, m = Math.sqrt(mx * mx + my * my);
          if (m > lim) { mx *= lim / m; my *= lim / m; }
          dx = mx / s; dy = my / s;
        }
        if (it.drag) { dx = 0; dy = 0; }
        tog(it.el, 'np-on', on);
        tog(it.el, 'np-hot', hot);
        it.dot.style.setProperty('--dx', dx.toFixed(1) + 'px');
        it.dot.style.setProperty('--dy', dy.toFixed(1) + 'px');
      });
    }

    function schedule() { if (!raf) raf = requestAnimationFrame(update); }
    function onPointer(e) { last = { x: e.clientX, y: e.clientY }; schedule(); }
    function onLeave() { last = null; schedule(); }

    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    window.addEventListener('resize', schedule);
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro) ro.observe(container);

    // ---------- 拖线 ----------
    function curve(x1, y1, x2, y2, side) {
      var dir = side === 'left' ? -1 : 1, k = Math.max(50, Math.abs(x2 - x1) * 0.5);
      return 'M' + x1 + ' ' + y1 + 'C' + (x1 + dir * k) + ' ' + y1 + ' ' + (x2 - dir * k) + ' ' + y2 + ' ' + x2 + ' ' + y2;
    }

    function startDrag(it, e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      var b = it.dot.getBoundingClientRect();
      var x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;

      line = document.createElementNS(NS, 'svg');
      line.setAttribute('class', 'np-line');
      line.style.setProperty('--np-c', o.accent);
      var gid = 'np-g' + (++uid);
      var defs = document.createElementNS(NS, 'defs');
      var lg = document.createElementNS(NS, 'linearGradient');
      lg.setAttribute('id', gid);
      lg.setAttribute('gradientUnits', 'userSpaceOnUse');
      [[0, o.accent], [1, o.accent2]].forEach(function (a) {
        var st = document.createElementNS(NS, 'stop');
        st.setAttribute('offset', a[0]);
        st.setAttribute('stop-color', a[1]);
        lg.appendChild(st);
      });
      defs.appendChild(lg);
      var path = document.createElementNS(NS, 'path');
      path.setAttribute('stroke', 'url(#' + gid + ')');
      var tip = document.createElementNS(NS, 'circle');
      tip.setAttribute('r', '3.5');
      tip.setAttribute('fill', o.accent2);
      line.appendChild(defs);
      line.appendChild(path);
      line.appendChild(tip);
      document.body.appendChild(line);

      dragging = it;
      it.drag = true;
      tog(it.el, 'np-drag', true);
      draw(e.clientX, e.clientY);
      schedule();
      o.onStart && o.onStart(it.def.id, it.side, x1, y1);

      function draw(x2, y2) {
        path.setAttribute('d', curve(x1, y1, x2, y2, it.side));
        lg.setAttribute('x1', x1); lg.setAttribute('y1', y1);
        lg.setAttribute('x2', x2); lg.setAttribute('y2', y2);
        tip.setAttribute('cx', x2);
        tip.setAttribute('cy', y2);
      }
      function move(ev) {
        last = { x: ev.clientX, y: ev.clientY };
        draw(ev.clientX, ev.clientY);
        o.onMove && o.onMove(ev.clientX, ev.clientY);
      }
      function end(ev) {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (line && line.parentNode) line.parentNode.removeChild(line);
        line = null;
        dragging = null;
        it.drag = false;
        tog(it.el, 'np-drag', false);
        schedule();
        if (ev.type === 'pointerup') o.onEnd && o.onEnd(it.def.id, it.side, ev.clientX, ev.clientY, ev);
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    }

    build();
    schedule();

    function find(id) { return items.filter(function (i) { return i.def.id === id; })[0]; }

    return {
      /** 端口已连上（常亮实心） */
      setLinked: function (id, on) { var it = find(id); if (it) { it.linked = !!on; tog(it.el, 'np-linked', !!on); } },
      /** 改右侧计数文字，如 '1/9' */
      setCount: function (id, text) { var it = find(id); if (it && it.cn) it.cn.textContent = text; },
      setAccent: function (c) { o.accent = c; applyTheme(); },
      /** 端口定义变了（增减端口）时重建 */
      refresh: function (ports) { if (ports) o.ports = ports; build(); schedule(); },
      destroy: function () {
        window.removeEventListener('pointermove', onPointer);
        document.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('blur', onLeave);
        window.removeEventListener('resize', schedule);
        if (ro) ro.disconnect();
        if (raf) cancelAnimationFrame(raf);
        if (line && line.parentNode) line.parentNode.removeChild(line);
        if (layer.parentNode) layer.parentNode.removeChild(layer);
      }
    };
  }

  global.mountNodePorts = mountNodePorts;
})(window);



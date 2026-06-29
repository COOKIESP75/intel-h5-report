/**
 * PerfMonitor — 轻量级前端性能监视器
 *
 * 用法:
 *   1. 引入本脚本
 *   2. 在需要重置 per-slide 最低帧率时调用 PerfMonitor.setSlideIndex(n)
 *   3. 按 ~ 键切换显示/隐藏
 *
 * 特性:
 *   - 实时 FPS / 帧耗时
 *   - 120 帧历史 sparkline
 *   - 每页最低帧率追踪
 *   - Long Task 监测
 *   - 拖拽 reposition
 *   - ~ 键 toggle
 */
(function() {
  'use strict';

  /* ========================================
     配置
     ======================================== */
  var CONFIG = {
    visibleByDefault: true,    // 是否默认显示
    toggleKey: '~',            // 切换快捷键
    histLength: 120,           // sparkline 历史帧数
    targetFps: 60,             // 目标帧率(用于百分比条)
    theme: {
      bg: 'rgba(5,13,20,0.82)',
      border: 'rgba(108,180,238,0.10)',
      fpsGood: 'rgba(108,180,238,0.7)',
      fpsWarn: 'rgba(238,200,80,0.7)',
      fpsBad:  'rgba(238,80,80,0.7)',
    }
  };

  /* ========================================
     状态
     ======================================== */
  var _vis = CONFIG.visibleByDefault;
  var _fc = 0, _ft = 0, _fps = 0;
  var _minFps = CONFIG.targetFps;
  var _slideMin = {};
  var _currentSlide = 0;
  var _lastSlide = -1;
  var _ltCount = 0;
  var _hist = new Float32Array(CONFIG.histLength);
  var _histIdx = 0;
  var _t0 = performance.now();

  /* ========================================
     创建 DOM
     ======================================== */
  var _el = document.createElement('div');
  _el.id = '__perf__';
  _el.innerHTML =
    '<div style="display:flex;align-items:center;gap:12px;font-family:monospace;font-size:12px;line-height:1">' +
      '<span id="__pfps" style="color:#6cb4ee;font-weight:700;font-size:15px">--</span>' +
      '<span style="color:rgba(255,255,255,0.35)">FPS</span>' +
      '<span id="__pbar" style="flex:1;height:4px;background:rgba(255,255,255,0.06);border-radius:2px;overflow:hidden">' +
        '<span id="__pfill" style="display:block;height:100%;width:50%;border-radius:2px;transition:width 0.1s,background 0.1s"></span>' +
      '</span>' +
      '<span id="__pms" style="color:rgba(255,255,255,0.5);min-width:40px;text-align:right">--</span>' +
      '<span id="__pslide" style="color:rgba(180,220,245,0.4);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">slide 0</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;margin-top:3px;font-size:10px;color:rgba(255,255,255,0.25)">' +
      '<span id="__pmin">min:--</span>' +
      '<span id="__plong">long:0</span>' +
      '<span id="__phint" style="margin-left:auto;opacity:0.3">~ toggle</span>' +
    '</div>' +
    '<canvas id="__pspark" width="240" height="22" style="width:240px;height:22px;margin-top:2px;display:block"></canvas>';

  Object.assign(_el.style, {
    position:'fixed', right:'14px', top:'14px', zIndex:999999,
    background: CONFIG.theme.bg,
    backdropFilter:'blur(10px)',
    WebkitBackdropFilter:'blur(10px)',
    border:'1px solid ' + CONFIG.theme.border,
    borderRadius:'10px', padding:'10px 14px 8px',
    fontFamily:'monospace', cursor:'grab',
    userSelect:'none',
    display: _vis ? 'block' : 'none',
    boxShadow:'0 4px 24px rgba(0,0,0,0.4)'
  });
  document.body.appendChild(_el);

  /* ========================================
     节点缓存
     ======================================== */
  var _fpsEl   = document.getElementById('__pfps');
  var _fillEl  = document.getElementById('__pfill');
  var _msEl    = document.getElementById('__pms');
  var _slideEl = document.getElementById('__pslide');
  var _minEl   = document.getElementById('__pmin');
  var _longEl  = document.getElementById('__plong');
  var _spark   = document.getElementById('__pspark');
  var _sctx    = _spark.getContext('2d');

  /* ========================================
     拖拽
     ======================================== */
  var _drag = false, _dx = 0, _dy = 0;
  _el.addEventListener('mousedown', function(e) {
    _drag = true;
    _dx = e.clientX - _el.offsetLeft;
    _dy = e.clientY - _el.offsetTop;
    _el.style.cursor = 'grabbing';
  });
  document.addEventListener('mousemove', function(e) {
    if (!_drag) return;
    _el.style.left = (e.clientX - _dx) + 'px';
    _el.style.right = 'auto';
    _el.style.top = (e.clientY - _dy) + 'px';
  });
  document.addEventListener('mouseup', function() {
    _drag = false;
    _el.style.cursor = 'grab';
  });

  /* ========================================
     Long Task Observer
     ======================================== */
  try {
    var _obs = new PerformanceObserver(function(list) {
      _ltCount += list.getEntries().length;
    });
    _obs.observe({type: 'longtask', buffered: false});
  } catch(e) {}

  /* ========================================
     切换 (默认 ~ 键)
     ======================================== */
  document.addEventListener('keydown', function(e) {
    if (e.key === CONFIG.toggleKey || e.key === '`') {
      _vis = !_vis;
      _el.style.display = _vis ? 'block' : 'none';
    }
  });

  /* ========================================
     外部 API: 设置当前幻灯片索引
     ======================================== */
  window.PerfMonitor = {
    setSlideIndex: function(idx) {
      _currentSlide = typeof idx === 'number' ? idx : 0;
    },
    show: function() { _vis = true; _el.style.display = 'block'; },
    hide: function() { _vis = false; _el.style.display = 'none'; },
    toggle: function() { _vis = !_vis; _el.style.display = _vis ? 'block' : 'none'; },
  };

  /* ========================================
     主循环
     ======================================== */
  !function _tick(now) {
    _fc++;

    // 帧间隔
    var _dt = now - (_tick._last || now);
    _tick._last = now;
    if (_dt < 100 && _dt > 0) _ft = _dt;

    // 幻灯片切换检测
    if (_currentSlide !== _lastSlide) {
      _lastSlide = _currentSlide;
      _slideMin[_currentSlide] = CONFIG.targetFps;
      _minFps = CONFIG.targetFps;
      _ltCount = 0;
    }

    // 每秒统计
    var _elapsed = now - _t0;
    if (_elapsed >= 1000) {
      _fps = Math.round(_fc * 1000 / _elapsed);
      _fc = 0;
      _t0 = now;

      // per-slide 最低帧率
      if (_currentSlide >= 0) {
        if (!_slideMin[_currentSlide] || _fps < _slideMin[_currentSlide]) {
          _slideMin[_currentSlide] = _fps;
        }
      }
      _minFps = _slideMin[_currentSlide] || _fps;

      // sparkline 更新
      _hist[_histIdx % CONFIG.histLength] = Math.min(_fps, CONFIG.targetFps);
      _histIdx++;
      _sctx.clearRect(0, 0, 240, 22);
      var _len = Math.min(_histIdx, CONFIG.histLength);
      for (var _pi = 0; _pi < _len - 1; _pi++) {
        var _v1 = _hist[(_histIdx - _len + _pi) % CONFIG.histLength] / CONFIG.targetFps;
        var _v2 = _hist[(_histIdx - _len + _pi + 1) % CONFIG.histLength] / CONFIG.targetFps;
        var _x1 = _pi / CONFIG.histLength * 240;
        var _x2 = (_pi+1) / CONFIG.histLength * 240;
        var _y1 = 22 - _v1 * 18;
        var _y2 = 22 - _v2 * 18;
        _sctx.beginPath();
        _sctx.moveTo(_x1, _y1);
        _sctx.lineTo(_x2, _y2);
        var _avg = (_v1 + _v2) / 2;
        _sctx.strokeStyle = _avg > 0.7 ? CONFIG.theme.fpsGood :
                            _avg > 0.4 ? CONFIG.theme.fpsWarn : CONFIG.theme.fpsBad;
        _sctx.lineWidth = 1.5;
        _sctx.stroke();
      }
    }

    // 每帧 UI 更新
    _fpsEl.textContent = _fps || '--';
    var _pct = _fps ? Math.min(_fps / CONFIG.targetFps * 100, 100) : 0;
    _fillEl.style.width = _pct + '%';
    _fillEl.style.background = _pct > 60 ? CONFIG.theme.fpsGood :
                               _pct > 35 ? CONFIG.theme.fpsWarn : CONFIG.theme.fpsBad;
    _msEl.textContent = (_ft < 100 ? _ft : 0).toFixed(1) + 'ms';
    _slideEl.textContent = 'slide ' + _currentSlide;
    _minEl.textContent = 'min:' + _minFps;
    _longEl.textContent = 'long:' + _ltCount;

    requestAnimationFrame(_tick);
  }(0);

})();

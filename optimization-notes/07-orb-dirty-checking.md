# 7. 装饰球 transform 脏检测

## 问题

9 个装饰球每帧无差别写入 `style.transform`：

```js
O.forEach(function(s) {
  // ... 物理计算 ...
  s.el.style.transform = 'translate(' + s.x + 'px,' + s.y + 'px)';
});
```

与卡片一样，鼠标静止时装饰球仍然每帧生成新字符串写入 DOM。

## 改动

添加与卡片相同的脏检测模式：

```js
// 状态初始化（orb map 中）
var O = orbs.map(function(el, i) {
  return {
    el: el, homeX: 0, homeY: 0, x: 0, y: 0,
    vx: 0, vy: 0, phase: i * 2.3 + Math.random(),
    _qOx: NaN, _qOy: NaN   // ← 缓存字段
  };
});

// 每帧更新
var _qOx = Math.round(s.x * 4) / 4;  // 精度 0.25px
var _qOy = Math.round(s.y * 4) / 4;
if (_qOx !== s._qOx || _qOy !== s._qOy) {
  s._qOx = _qOx;
  s._qOy = _qOy;
  s.el.style.transform = 'translate(' + _qOx + 'px,' + _qOy + 'px)';
}
```

## 注

装饰球的量化精度略低于卡片（0.25px vs 0.5px），这是因为装饰球尺寸较小，更高精度维持平滑视觉。

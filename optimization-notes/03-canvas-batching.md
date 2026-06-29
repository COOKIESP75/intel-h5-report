# 3. Canvas 拖拽线批量绘制

## 问题

原代码在每张卡片的 `S.forEach` 循环内独立绘制拖拽线：

```js
S.forEach(function(s) {
  // ... 物理更新 ...
  
  if (disp > 2) {
    var alpha = Math.min(.10, disp / MAX_DISP * .10);
    ctx.beginPath();                    // ← 每张卡片 1 次
    ctx.moveTo(s.homeX, s.homeY);
    ctx.lineTo(s.homeX + s.x, s.homeY + s.y);
    ctx.strokeStyle = 'rgba(255,255,255,' + alpha + ')';
    ctx.lineWidth = 1;
    ctx.stroke();                       // ← 每张卡片 1 次 stroke

    ctx.beginPath();                    // ← 每张卡片再 1 次
    ctx.arc(s.homeX, s.homeY, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + (alpha * .7) + ')';
    ctx.fill();                         // ← 每张卡片 1 次 fill
  }
});
```

24 张卡片 = 最多 24 次 `beginPath` + 24 次 `stroke` + 24 次 `fill`。每次 `stroke()` 都是昂贵的上下文刷新操作。

## 改动

将拖拽线移出 `S.forEach` 循环，统一收集路径后批量 stroke：

```js
/* 所有卡片的拖拽线收集到单一路径 */
ctx.beginPath();
S.forEach(function(s) {
  var dd = Math.sqrt(s.x * s.x + s.y * s.y);
  if (dd > 2) {
    ctx.moveTo(s.homeX, s.homeY);
    ctx.lineTo(s.homeX + s.x, s.homeY + s.y);
  }
});
ctx.strokeStyle = 'rgba(255,255,255,0.06)';
ctx.lineWidth = 1;
ctx.stroke();  // 单次 stroke 包含所有线段
```

## 效果

- 每帧 draw call 数：96 次 → 2 次（1 次 beginPath + 1 次 stroke）
- 移除了原点圆点（`arc/fill`），该效果在环形布局中视觉上无意义
- 使用固定透明度 `0.06` 替代 per-card 动态 alpha，进一步减少每帧计算

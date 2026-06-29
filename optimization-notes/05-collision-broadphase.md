# 5. 碰撞检测粗筛阶段

## 问题

原碰撞检测直接计算每对的完整 AABB 重叠检测：

```js
for (var i = 0; i < S.length; i++) {
  for (var j = i + 1; j < S.length; j++) {
    var a = S[i], b = S[j];

    /* 直接计算完整边界 */
    var aL = a.homeX + a.x - a.hw, aR = a.homeX + a.x + a.hw;
    var aT = a.homeY + a.y - a.hh, aB = a.homeY + a.y + a.hh;
    var bL = b.homeX + b.x - b.hw, bR = b.homeX + b.x + b.hw;
    var bT = b.homeY + b.y - b.hh, bB = b.homeY + b.y + b.hh;

    var oL = Math.max(aL, bL), oR = Math.min(aR, bR);
    var oT = Math.max(aT, bT), oB = Math.min(aB, bB);

    if (oL < oR && oT < oB) {
      // ... 8 次加减 + 4 次 min/max 白做了
    }
  }
}
```

24 张卡片 → 276 对。大多数卡片相距甚远，根本不重叠，但每对都做全套边界计算。

## 改动

在完整边界计算之前增加中心距离预检：

```js
for (var i = 0; i < S.length; i++) {
  for (var j = i + 1; j < S.length; j++) {
    var a = S[i], b = S[j];

    /* 粗筛：中心距离超过半宽+半高则跳过 */
    var _dx = (a.homeX + a.x) - (b.homeX + b.x);
    var _dy = (a.homeY + a.y) - (b.homeY + b.y);
    if (Math.abs(_dx) > a.hw + b.hw || Math.abs(_dy) > a.hh + b.hh) continue;

    /* 只有可能重叠时才执行完整边界计算 */
    var aL = a.homeX + a.x - a.hw, aR = ...;
    // ...
  }
}
```

## 原理

AABB 不相交的充要条件：在 X 轴或 Y 轴上投影不重叠。

`|centerA.x - centerB.x| > halfWidthA + halfWidthB` 意味着在 X 轴上不可能重叠。

这个判断只需要 2 次减法 + 1 次绝对值 + 1 次加法 + 1 次比较（每轴），远少于完整边界计算的 8 次加减 + 4 次 min/max + 4 次比较 + 重叠面积计算。

## 效果

- 环形布局中大多数卡片对不相交
- 只有环形内相邻卡片需要完整检测
- 典型场景下跳过 80%+ 的完整边界计算

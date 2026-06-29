# Intel 缩肛词云 H5 性能优化记录

针对三个词云页面（`7/5.html`、`9/5.html`、`13/learn.html`）的性能优化，帧延迟从 ~30ms 降至 ~12ms。

## 优化内容

| # | 优化项 | 瓶颈类型 | 效果 |
|---|--------|----------|------|
| 1 | SVG 液态玻璃滤镜禁用 | GPU | 消除 SDF 置换贴图每帧合成 |
| 2 | `backdrop-filter: blur()` 移除 | GPU | 24-32 层叠加模糊合成 → 直接半透明 |
| 3 | Canvas 拖拽线批量绘制 | CPU draw call | per-card 4× beginPath → 1 次 |
| 4 | transform 字符串脏检测 | CPU GC | 每帧避免 24 次字符串分配 |
| 5 | filter 字符串脏检测 + toFixed 消除 | CPU GC | 同上，避免临时对象 |
| 6 | 碰撞检测粗筛阶段 | CPU | 跳过大部分不相交对的全量边界计算 |
| 7 | 碰撞检测降频 | CPU | O(n²) CPU 开销减少 66% |
| 8 | 装饰球 transform 脏检测 | CPU DOM | 减少 9 个 orb 的 DOM 写入 |

## 文件说明

- `01-svg-filter.md` — SVG 液态玻璃滤镜
- `02-backdrop-filter.md` — backdrop-filter blur 移除
- `03-canvas-batching.md` — Canvas 批量绘制
- `04-dirty-checking.md` — transform/filter 脏检测
- `05-collision-broadphase.md` — 碰撞检测粗筛
- `06-collision-throttle.md` — 碰撞检测降频
- `07-orb-dirty-checking.md` — 装饰球脏检测

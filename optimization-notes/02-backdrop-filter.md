# 2. `backdrop-filter: blur()` 移除

## 问题

`9/5.html` 和 `13/learn.html` 使用了 `backdrop-filter: blur(22px) saturate(1.4)`，`7/5.html` 使用了 `blur(6px) saturate(1.25)`。

`backdrop-filter: blur()` 是 GPU 密集操作。每张卡片需要：
1. 将背后所有内容合成到一张离屏纹理
2. 执行高斯模糊 + 饱和度调整
3. 将结果作为卡片背景合成到最终画面

当 24-32 张卡片在环形布局中互相重叠时，浏览器无法有效复用合成结果 —— 每张卡片都需要独立捕获其背后的完整画面（包含其他卡片），产生 O(n²) 级 GPU 合成工作量。配合 `will-change: transform`（独立合成层），更进一步加剧 GPU 带宽压力。

## 分析

卡片已有的视觉效果足以支撑玻璃质感：
- `background: rgba(79,195,247,.08)` — 半透明底色
- `border: 1.5px solid rgba(79,195,247,.25)` — 带色边框
- `box-shadow: ...` — 阴影深度
- `::before` 线性渐变高光
- `.card-shine` 径向渐变光泽
- `.card-glow` 边缘辉光

移除 `backdrop-filter` 后肉眼几乎看不出区别。

## 改动

**之前：**
```css
.card {
  backdrop-filter: blur(22px) saturate(1.4);
  -webkit-backdrop-filter: blur(22px) saturate(1.4);
}
```

**之后：**
```css
.card {
  /* backdrop-filter 已移除，仅靠 rgba + 渐变维持玻璃质感 */
}
```

## 效果

消除了第二大的 GPU 瓶颈。此项 + SVG 滤镜禁用后，帧延迟大幅下降。

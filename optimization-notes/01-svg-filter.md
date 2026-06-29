# 1. SVG 液态玻璃滤镜禁用

## 问题

原代码使用 `createLiquidGlassFilter()` 生成一个 SVG `<feDisplacementMap>` 滤镜，通过 SDF 圆角矩形计算生成 128×128 位移贴图，每帧对 24 张卡片应用 `backdrop-filter: url(#__glass_filter__)`。

这导致每帧：
- 浏览器需要将每张卡片背后的内容渲染到离屏纹理
- 应用 SDF 置换映射（像素级别的坐标偏移）
- 再合成到最终画面

24 张重叠卡片的级联合成是最大的 GPU 瓶颈。

## 改动

注释掉 `createLiquidGlassFilter()` 调用，将 CSS 从 SVG 滤镜引用改为纯 CSS：

**之前：**
```css
.card {
  backdrop-filter: url(#__glass_filter__);
}
```

```js
createLiquidGlassFilter(); // 生成 128×128 置换贴图
```

**之后：**
```css
.card {
  /* 无 SVG 滤镜，仅纯 CSS 半透明 */
}
```

```js
// createLiquidGlassFilter(); // 已注释
```

## 效果

消除了最重的 GPU 合成瓶颈。CSS `backdrop-filter: blur()` 本身仍有开销，参见下一节。

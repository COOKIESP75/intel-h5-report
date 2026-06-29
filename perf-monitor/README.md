# PerfMonitor

轻量级前端性能监视器，实时显示 FPS、帧耗时、sparkline 历史趋势图。

## 用法

```html
<script src="perf-monitor.js"></script>
```

默认显示在屏幕右上角，按 **`~`** 键切换显示/隐藏，拖拽可 reposition。

## API

```js
PerfMonitor.setSlideIndex(n)  // 设置当前幻灯片索引，重置 per-slide 最低帧率统计
PerfMonitor.show()            // 显示
PerfMonitor.hide()            // 隐藏
PerfMonitor.toggle()          // 切换
```

## 特性

- 实时 FPS + 帧耗时显示
- 120 帧 sparkline 折线图
- 每页最低帧率追踪（调用 `setSlideIndex` 时自动重置）
- Long Task 监测
- 拖拽 reposition
- ~ 键 toggle

## 配置

在 `perf-monitor.js` 顶部的 `CONFIG` 对象中可调整：

| 选项 | 默认值 | 说明 |
|------|--------|------|
| visibleByDefault | true | 初始是否可见 |
| toggleKey | '~' | 切换快捷键 |
| histLength | 120 | sparkline 历史帧数 |
| targetFps | 60 | 目标帧率 |

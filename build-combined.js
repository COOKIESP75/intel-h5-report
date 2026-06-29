const fs = require('fs');
const path = require('path');

const BASE = 'D:\\intel shit h5';
const imgCache = {};

function toBase64(filePath) {
  if (imgCache[filePath]) return imgCache[filePath];
  const absPath = path.resolve(BASE, filePath);
  try {
    const data = fs.readFileSync(absPath);
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
    const uri = `data:${mimeMap[ext] || 'image/png'};base64,${data.toString('base64')}`;
    imgCache[filePath] = uri;
    return uri;
  } catch (e) {
    return '';
  }
}

const pages = [
  { path: 'preface/index.html',      label: 'preface' },
  { path: '1/index.html',            label: 'p1' },
  { path: '2/2.html',                label: 'p2' },
  { path: '3/14700kf openup.html',  label: 'p3' },
  { path: '5/5.html',                label: 'p5' },
  { path: '6/6.html',                label: 'p6' },
  { path: '7/5.html',                label: 'p7' },
  { path: '8/oc-log-h5.html',        label: 'p8' },
  { path: '新建文件夹/index.html',    label: 'p_survey' },
  { path: '9/memory-controller.html', label: 'p9' },
  { path: 'vote/index.html',         label: 'p_vote' },
];

function readFile(filePath) {
  return fs.readFileSync(path.resolve(BASE, filePath), 'utf8');
}

function getBodyHTML(filePath) {
  let html = readFile(filePath);
  html = html.replace(/<title>[\s\S]*?<\/title>/, '');
  html = html.replace(/<link[^>]*fonts\.googleapis[^>]*>/gi, '');
  html = html.replace(/<link[^>]*preconnect[^>]*>/gi, '');
  html = html.replace(/<link[^>]*gstatic[^>]*>/gi, '');
  html = html.replace(/<style>[\s\S]*?<\/style>/g, '');
  html = html.replace(/<script[\s\S]*?<\/script>/g, '');
  html = html.replace(/@import\s+(?:url\s*)?\(?[^)]+\)?\s*;?/gi, '');
  const m = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return m ? m[1].trim() : '';
}

function getCSS(filePath) {
  let html = readFile(filePath);
  const styles = [];
  const re = /<style>([\s\S]*?)<\/style>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    let css = m[1];
    css = css.replace(/@import\s+(?:url\s*)?\(?[^)]+\)?\s*;?/gi, '');
    styles.push(css);
  }
  return styles.join('\n');
}

function getJS(filePath) {
  let html = readFile(filePath);
  const scripts = [];
  const re = /<script(?!\s+src)[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const s = m[1].trim();
    if (s) scripts.push(s);
  }
  return scripts.join('\n\n');
}

function scopeCSS(css, prefix) {
  let depth = 0, start = 0, rules = [];
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
    else if (css[i] === '/' && css[i+1] === '*') {
      const end = css.indexOf('*/', i+2);
      if (end > -1) { i = end + 1; continue; }
    }
    if (depth === 0 && css[i] === '}') {
      rules.push(css.substring(start, i+1));
      start = i + 1;
    }
  }
  if (start < css.length) rules.push(css.substring(start));

  return rules.map(rule => {
    const t = rule.trim();
    if (!t) return '';
    const brace = t.indexOf('{');
    if (brace === -1) return t;

    const sel = t.substring(0, brace);
    let body = t.substring(brace);

    if (sel.includes('@keyframes')) {
      return sel.replace(/@keyframes\s+(\S+)/, (_, n) => `@keyframes ${prefix}-${n}`) + body;
    }
    if (sel.startsWith('@')) return t;

    const newSel = sel.split(',').map(s => {
      s = s.trim();
      if (s === 'body' || s === 'html' || s === ':root') return `.${prefix}`;
      if (s.includes(prefix)) return s;
      return `.${prefix} ${s}`;
    }).join(',\n');

    // Convert position:fixed to position:absolute for page-scoped content
    body = body.replace(/position\s*:\s*fixed/gi, 'position: absolute');
    // Remove overflow:hidden from page containers (needed for scrolling)
    body = body.replace(/overflow\s*:\s*hidden/gi, 'overflow: visible');
    // Remove min-height on (formerly) body - page already has min-height
    body = body.replace(/min-height\s*:\s*100vh/gi, '');

    return newSel + ' ' + body;
  }).filter(Boolean).join('\n');
}

function processHTMLContent(html, pageDir) {
  html = html.replace(/<img([^>]*)src\s*=\s*"([^"]+)"([^>]*)>/gi, (match, before, src, after) => {
    const relPath = path.join(pageDir, src);
    const b64 = toBase64(relPath);
    if (b64) return `<img${before}src="${b64}"${after}>`;
    return match;
  });
  html = html.replace(/url\(['"]?([^'")\s]+)['"]?\)/gi, (match, url) => {
    if (url.startsWith('data:') || url.startsWith('#')) return match;
    const relPath = path.join(pageDir, url);
    const b64 = toBase64(relPath);
    if (b64) return `url("${b64}")`;
    return match;
  });
  return html;
}

function processCSSContent(css, pageDir) {
  return css.replace(/url\(['"]?([^'")\s]+)['"]?\)/gi, (match, url) => {
    if (url.startsWith('data:') || url.startsWith('#') || url.startsWith('http')) return match;
    const relPath = path.join(pageDir, url);
    const b64 = toBase64(relPath);
    if (b64) return `url("${b64}")`;
    return match;
  });
}

function build() {
  let allCSS = [];
  let allHTML = [];
  let allJS = [];
  let hasECharts = false;

  // Pre-compute thumbnails for preface page
  const thumbDir = path.resolve(BASE, 'preface/thumbnails');
  const thumbB64 = {};
  try { fs.readdirSync(thumbDir).forEach(f => {
    const ext = path.extname(f).toLowerCase();
    if (['.jpg','.jpeg','.png'].includes(ext)) {
      const b64 = toBase64('preface/thumbnails/' + f);
      if (b64) thumbB64[f] = b64;
    }
  }); } catch(e) {}
  const coverB64 = toBase64('preface/1.png') || '';

  pages.forEach((page, idx) => {
    const prefix = 'page-' + idx;
    const pageDir = path.dirname(page.path);
    console.log('[' + idx + '] ' + page.path + ' -> .' + prefix);

    // CSS
    let css = getCSS(page.path);
    css = processCSSContent(css, pageDir);
    allCSS.push('/* Page ' + idx + ' */\n' + scopeCSS(css, prefix));

    // HTML
    let bodyHTML = getBodyHTML(page.path);
    bodyHTML = processHTMLContent(bodyHTML, pageDir);
    bodyHTML = bodyHTML.replace(/\bid\s*=\s*"(\w+)"/g, function(_, id) { return 'id="' + prefix + '-' + id + '"'; });
    bodyHTML = bodyHTML.replace(/\bfor\s*=\s*"(\w+)"/g, function(_, f) { return 'for="' + prefix + '-' + f + '"'; });
    allHTML.push('<section class="page ' + prefix + '" id="' + prefix + '">\n' + bodyHTML + '\n</section>');

    // JS
    let js = getJS(page.path);
    if (js.trim()) {
      // Special handling: preface page dynamic thumbnails
      if (idx === 0) {
        // Replace the videoData array: filename references -> base64
        Object.keys(thumbB64).forEach(function(fname) {
          var re = new RegExp("'" + fname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'", 'g');
          js = js.replace(re, "'" + thumbB64[fname] + "'");
        });
        // Replace '../1.png' with cover base64
        if (coverB64) js = js.replace(/'\.\.\/1\.png'/g, "'" + coverB64 + "'");
        // Modify buildCard to use d.file directly (now contains base64)
        js = js.replace(/src="thumbnails\/\$\{d\.file\}"/g, 'src="${d.file}"');
      }

      // Scope JS by prefixing DOM queries
      var scoped = js;

      // Strip DOMContentLoaded wrapper (scripts run after DOM is ready)
      var dclMatch = scoped.match(/document\.addEventListener\(['"]DOMContentLoaded['"],\s*function\s*\(\)\s*\{/);
      if (dclMatch) {
        var braceStart = dclMatch.index + dclMatch[0].length - 1; // position of the opening {
        // Count braces to find matching closing }
        var depth = 0;
        var closePos = braceStart;
        for (var ci = braceStart; ci < scoped.length; ci++) {
          if (scoped[ci] === '{') depth++;
          else if (scoped[ci] === '}') {
            depth--;
            if (depth === 0) { closePos = ci; break; }
          }
        }
        // Extract code before DCL, then the callback content, then rest after closing
        var beforeDCL = scoped.substring(0, dclMatch.index);
        var callbackContent = scoped.substring(braceStart + 1, closePos);
        var afterDCL = scoped.substring(closePos + 1);
        // Skip )}; or );
        afterDCL = afterDCL.replace(/^\)\s*;?\s*/, '');
        scoped = beforeDCL + callbackContent + afterDCL;
      }

      scoped = scoped.replace(/getElementById\(['"](\w+)['"]\)/g, function(_, id) {
        return "getElementById('" + prefix + "-" + id + "')";
      });

      scoped = scoped.replace(/(querySelector(?:All)?)\s*\(\s*['"]\s*#(\w+)\s*['"]\s*\)/g, function(_, qs, id) {
        return qs + "('#" + prefix + "-" + id + "')";
      });

      // Prefix IDs in compound querySelector selectors (e.g., '#id .class')
      scoped = scoped.replace(/(querySelector(?:All)?\s*\(\s*['"][^'"]*)#(\w+)/g, function(_, before, id) {
        return before + '#' + prefix + '-' + id;
      });
      // Scope class-based querySelector to page container (preserve the '.' and opening quote)
      scoped = scoped.replace(/document\.(querySelector(?:All)?)\s*\(\s*['"]\s*\./g, function(_, method) {
        return "document.getElementById('" + prefix + "')." + method + "('.";
      });

      // Prefix keyframe names in JS
      var kfs = css.match(/@keyframes\s+(\S+)/g) || [];
      kfs.forEach(function(kf) {
        var name = kf.replace('@keyframes ', '').trim();
        scoped = scoped.replace(new RegExp("'" + name + "'", 'g'), "'" + prefix + "-" + name + "'");
      });

      allJS.push('/* Page ' + idx + ' */\n(function(){\n' + scoped + '\n})();');
    }

    if (js.includes('echarts')) hasECharts = true;
  });

  var output = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8">\n';
  output += '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">\n';
  output += '<title>Intel 13/14代 CPU 体质危机 · 完整报告</title>\n';
  output += '<link rel="preconnect" href="https://fonts.googleapis.com">\n';
  output += '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n';
  output += '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@200;300;400;500;700;900&family=Nunito:wght@300;400;600;700;800;900&family=DM+Mono:wght@300;400;500&display=swap" rel="stylesheet">\n';
  if (hasECharts) output += '<script src="https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js"><\/script>\n';
  output += '<style>\n';
  output += '*{margin:0;padding:0;box-sizing:border-box;}\n';
  output += 'html{scroll-behavior:smooth;}\n';
  output += 'body{overflow-x:hidden;background:#000;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;color:#fff;}\n';
  output += '.page{min-height:100vh;width:100%;position:relative;overflow:visible;}\n';
  output += '#nav-dots{position:fixed;right:16px;top:50%;transform:translateY(-50%);z-index:9999;display:flex;flex-direction:column;gap:10px;pointer-events:none;}\n';
  output += '#nav-dots a{display:block;width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,0.2);border:1.5px solid rgba(255,255,255,0.3);transition:all 0.3s ease;pointer-events:auto;text-decoration:none;}\n';
  output += '#nav-dots a:hover,#nav-dots a.active{background:rgba(255,255,255,0.8);border-color:rgba(255,255,255,0.9);transform:scale(1.3);}\n';
  output += '#scroll-hint{position:fixed;bottom:30px;left:50%;transform:translateX(-50%);z-index:9998;color:rgba(255,255,255,0.2);font-size:12px;letter-spacing:2px;animation:hintPulse 2s ease-in-out infinite;pointer-events:none;text-align:center;}\n';
  output += '@keyframes hintPulse{0%,100%{opacity:0.2;transform:translateX(-50%) translateY(0);}50%{opacity:0.6;transform:translateX(-50%) translateY(-6px);}}\n';
  output += '.page-0{background:#050d14;}\n.page-1{background:#080a0c;}\n.page-2{background:#000;}\n.page-3{background:#000;}\n.page-5{background:#000;}\n.page-8{background:#0a0a0f;}\n';
  output += allCSS.join('\n\n');
  output += '\n</style>\n</head>\n<body>\n';
  output += '<div id="nav-dots"></div>\n<div id="scroll-hint">&#x2193; 向下滚动浏览完整报告 &#x2193;</div>\n';
  output += allHTML.join('\n\n<!-- ===== Next Page ===== -->\n\n');
  output += '\n<script>\n(function(){\n';
  output += 'var p=document.querySelectorAll(".page"),d=document.getElementById("nav-dots");\n';
  output += 'var l=["封面","引言","调查背景","CPU验证","半年对比","铭瑄配置","微星配置","超频记录","问题调查","内存控制器","统计数据"];\n';
  output += 'p.forEach(function(s,i){var a=document.createElement("a");a.href="#"+s.id;a.title=l[i]||"";a.dataset.index=i;d.appendChild(a);});\n';
  output += 'var links=d.querySelectorAll("a");\n';
  output += 'function update(){var sy=window.scrollY,vh=window.innerHeight;\n';
  output += 'p.forEach(function(s,i){var r=s.getBoundingClientRect();\n';
  output += 'if(r.top<vh*0.6&&r.top+r.height>vh*0.2){links.forEach(function(l){l.classList.toggle("active",l.dataset.index==i);});}});\n';
  output += 'var h=document.getElementById("scroll-hint");if(h){h.style.opacity=sy>200?"0":"1";h.style.transition="opacity 0.5s";}}\n';
  output += 'update();window.addEventListener("scroll",update);window.addEventListener("resize",update);\n';
  output += '})();\n\n';
  output += allJS.join('\n\n');
  output += '\n</script>\n</body>\n</html>';

  var outPath = path.resolve(BASE, 'combined-report.html');
  fs.writeFileSync(outPath, output, 'utf8');
  var sizeMB = (Buffer.byteLength(output) / 1024 / 1024).toFixed(2);
  console.log('\nDone! Output: ' + outPath);
  console.log('File size: ' + sizeMB + ' MB');
}

build();

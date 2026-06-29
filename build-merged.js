const fs = require('fs');
const path = require('path');

const DIR = 'D:/新建文件夹 (7)/intel缩肛调查H5报告';

function readFile(p) {
  return fs.readFileSync(path.join(DIR, p), 'utf-8');
}

// Read all pages
const pages = [
  { file: '0/index.html', id: 'page0', images: ['0/thumbnails/'] },
  { file: '1/index.html', id: 'page1', images: [] },
  { file: 'qqqqwwqqqqq/14700kf openup.html', id: 'page2', images: ['qqqqwwqqqqq/'] },
  { file: '2/comments.html', id: 'page3', images: ['2/'] },
  { file: '3/index.html', id: 'page4', images: ['3/'] },
  { file: '4/page_stats.html', id: 'page5', images: [] },
  { file: '4/page_charts.html', id: 'page6', images: [] },
  { file: '4/page_details.html', id: 'page7', images: [] },
  { file: '5/5.html', id: 'page8', images: [] },
  { file: '6/crisis.html', id: 'page9', images: ['6/'] },
  { file: '7/learn.html', id: 'page10', images: [] },
  { file: '8/2.html', id: 'page11', images: ['8/'] },
];

// Read raw content
pages.forEach(p => p.raw = readFile(p.file));

// =====================================================
// CSS namespacing helpers
// =====================================================
function namespaceCSS(css, prefix) {
  // Process @keyframes first
  css = css.replace(/@keyframes\s+(\S+)/g, (m, name) => {
    return '@keyframes ' + prefix + '-' + name;
  });

  // Split into rules and namespace selectors
  let result = '';
  let current = '';
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    let ch = css[i];
    current += ch;
    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth === 0) {
        // Process this complete rule
        let rule = current.trim();
        current = '';
        if (rule.startsWith('@media')) {
          // Process @media blocks: namespace the inner selectors too
          let firstBrace = rule.indexOf('{');
          let mediaQuery = rule.substring(0, firstBrace);
          let innerContent = rule.substring(firstBrace + 1, rule.lastIndexOf('}'));
          let namespacedInner = namespaceCSS(innerContent, prefix);
          result += mediaQuery + ' {\n' + namespacedInner + '}\n';
        } else if (rule.startsWith('@')) {
          result += rule + '\n';
        } else {
          // Namespace each selector
          let selectors = rule.substring(0, rule.lastIndexOf('{')).trim();
          let styleBlock = rule.substring(rule.lastIndexOf('{'));
          // Convert position: fixed to position: absolute inside slides
          styleBlock = styleBlock.replace(/position:\s*fixed/gi, 'position: absolute');
          let newSelectors = selectors.split(',').map(s => {
            s = s.trim();
            // html/body selectors: apply styles to the slide itself instead
            if (/^(html|body)(?:$|[#.:\s\[])/.test(s)) {
              s = s.replace(/^(html|body)/, '');
              // Rename CSS ID selectors to match renamed HTML IDs
              s = s.replace(/#([a-zA-Z][\w-]*)/g, (m, id) => {
                if (id.startsWith('page')) return m;
                return '#' + prefix + id.charAt(0).toUpperCase() + id.slice(1);
              });
              return '.' + prefix + s;
            }
            if (s.startsWith('@')) return s;
            // Rename CSS ID selectors to match renamed HTML IDs
            s = s.replace(/#([a-zA-Z][\w-]*)/g, (m, id) => {
              if (id.startsWith('page')) return m;
              return '#' + prefix + id.charAt(0).toUpperCase() + id.slice(1);
            });
            return '.' + prefix + ' ' + s;
          }).join(',\n');
          result += newSelectors + ' ' + styleBlock + '\n';
        }
      }
    }
  }
  if (current.trim()) result += current;
  return result;
}

// =====================================================
// Extract parts from each page
// =====================================================
function extractParts(html) {
  // Extract styles
  let styles = [];
  let styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let match;
  while ((match = styleRegex.exec(html)) !== null) {
    // Remove @import
    let css = match[1].replace(/@import\s+url\s*\([^)]+\)\s*;?/gi, '');
    styles.push(css);
  }

  // Extract body content
  let bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  let bodyContent = bodyMatch ? bodyMatch[1] : '';

  // Remove <style> and <script> from body
  bodyContent = bodyContent.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  bodyContent = bodyContent.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');

  // Extract scripts
  let scripts = [];
  let scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  while ((match = scriptRegex.exec(html)) !== null) {
    if (!match[0].includes('src=')) {
      scripts.push(match[1]);
    }
  }

  return { styles, bodyContent, scripts };
}

// =====================================================
// Process images in body content
// =====================================================
function fixImagePaths(html, dirPrefix) {
  if (!dirPrefix) return html;
  return html.replace(/src="(?!https?:\/\/)([^"]+)"/g, (m, src) => {
    // If the path already has a directory component, leave it as-is
    if (src.includes('/')) return m;
    // Skip data URIs
    if (src.startsWith('data:')) return m;
    return 'src="' + dirPrefix + src + '"';
  });
}

// =====================================================
// Process ID references in JS
// =====================================================
function processJS(js, pageId) {
  // Replace common ID references
  js = js.replace(/getElementById\s*\(\s*['"]([^'"]+)['"]\s*\)/g, (m, id) => {
    // Some IDs like 'bgCanvas' should be prefixed
    if (id.startsWith('page')) return m; // Already prefixed
    return "getElementById('" + pageId + id.charAt(0).toUpperCase() + id.slice(1) + "')";
  });

  // Replace querySelector #refs
  js = js.replace(/querySelector\s*\(\s*['"]#([^'"]+)['"]\s*\)/g, (m, id) => {
    return "querySelector('#" + pageId + id.charAt(0).toUpperCase() + id.slice(1) + "')";
  });

  // Replace animation name references
  // Those are used in style.el.style.animation = 'xxx'
  // Not common in JS code, skip

  // Fix canvas sizing (window.innerWidth/Height -> parentElement.clientWidth/Height)
  // For canvas elements inside slides
  js = js.replace(/canvas\.width\s*=\s*innerWidth/g, 'canvas.width=canvas.parentElement.clientWidth');
  js = js.replace(/canvas\.height\s*=\s*innerHeight/g, 'canvas.height=canvas.parentElement.clientHeight');
  js = js.replace(/bgCanvas\.width\s*=\s*innerWidth/g, 'bgCanvas.width=bgCanvas.parentElement.clientWidth');
  js = js.replace(/bgCanvas\.height\s*=\s*innerHeight/g, 'bgCanvas.height=bgCanvas.parentElement.clientHeight');

  return js;
}

// =====================================================
// Fix 'position: fixed' in body content
// =====================================================
function fixFixedPosition(html) {
  // Replace position: fixed with position: absolute (for elements inside swiper slides)
  html = html.replace(/position:\s*fixed/gi, 'position: absolute');
  return html;
}

// =====================================================
// Fix specific IDs in HTML
// =====================================================
function fixIds(html, pageId) {
  // Replace id="xxx" with id="pageIdXxx"
  html = html.replace(/\bid="([^"]+)"/g, (m, id) => {
    if (id.startsWith('page')) return m; // Already prefixed
    // Capitalize first letter
    return 'id="' + pageId + id.charAt(0).toUpperCase() + id.slice(1) + '"';
  });

  return html;
}

// =====================================================
// Fix JS references to specific IDs that need special handling
// =====================================================
function fixSpecificJS(js, pageId) {
  // Map of old ID to new ID (camelCase)
  const idMap = {
    'glassWorld': pageId + 'GlassWorld',
    'scene3d': pageId + 'Scene3d',
    'headline': pageId + 'Headline',
    'sceneInner': pageId + 'SceneInner',
    'heroInner': pageId + 'HeroInner',
    'stockChart': pageId + 'StockChart',
    'tethers': pageId + 'Tethers',
    'glow': pageId + 'Glow',
    'rightCap': pageId + 'RightCap',
    'stage': pageId + 'Stage',
    'imageContainer': pageId + 'ImageContainer',
    'glassFrame': pageId + 'GlassFrame',
    'scene': pageId + 'Scene',
    'cpu': pageId + 'Cpu',
    'cpuImg': pageId + 'CpuImg',
    'glowContainer': pageId + 'GlowContainer',
    'titleInner': pageId + 'TitleInner',
    'mainText': pageId + 'MainText',
    'starField': pageId + 'StarField',
    'sceneWrapper': pageId + 'SceneWrapper',
    'newsHeadline': pageId + 'NewsHeadline',
    'pieChart': pageId + 'PieChart',
    'barChart': pageId + 'BarChart',
    'bgParticles': pageId + 'BgParticles',
  };

  // Only apply to page-specific code (not global)
  Object.entries(idMap).forEach(([oldId, newId]) => {
    js = js.replace(new RegExp("getElementById\\s*\\(\\s*['\"]" + oldId + "['\"]\\s*\\)", 'g'),
                    "getElementById('" + newId + "')");
    js = js.replace(new RegExp("querySelector\\s*\\(\\s*['\"]" + oldId + "['\"]\\s*\\)", 'g'),
                    "querySelector('#" + newId + "'");
    js = js.replace(new RegExp("querySelector\\s*\\(\\s*['\"]" + '#' + oldId + "['\"]\\s*\\)", 'g'),
                    "querySelector('#" + newId + "'");
  });

  // Fix common canvas element references
  // 'bgCanvas' -> 'pageNBgCanvas'
  js = js.replace(/\bbgCanvas\b/g, pageId + 'BgCanvas');

  return js;
}

// =====================================================
// Handle specific page 5 (ECharts) CSS references
// =====================================================
function fixPage5CSS(css) {
  // Fix the .container::-webkit-scrollbar which shouldn't have .page-5 prefix
  css = css.replace(/\.page-5\s+\.container::/g, '.page-5 .container::');
  // Actually the namespaceCSS already handles this correctly
  return css;
}

// =====================================================
// Build the merged file
// =====================================================

let output = '<!DOCTYPE html>\n';
output += '<html lang="zh-CN">\n';
output += '<head>\n';
output += '<meta charset="UTF-8">\n';
output += '<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no">\n';
output += '<title>Intel 13/14th处理器质量问题调查报告</title>\n';
output += '<link rel="preconnect" href="https://fonts.googleapis.com">\n';
output += '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n';
output += '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@200;300;400;500;700;900&family=Nunito:wght@300;400;600;700;800;900&family=DM+Mono:wght@300;400;500&display=swap" rel="stylesheet">\n';
output += '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css">\n';
output += '<script src="https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js"><\/script>\n';

// Global styles
output += '<style>\n';
output += '  html, body { margin: 0; padding: 0; overflow: hidden; background: #000; font-family: "Noto Sans SC", "Microsoft YaHei", sans-serif; height: 100%; }\n';
output += '  .swiper { width: 100%; height: 100vh; }\n';
output += '  .swiper-slide { overflow-y: auto; overflow-x: hidden; position: relative; width: 100%; height: 100vh; flex-shrink: 0; }\n';
output += '  .swiper-pagination-bullet { background: rgba(255,255,255,0.4); opacity: 0.6; }\n';
output += '  .swiper-pagination-bullet-active { background: #6cb4ee; opacity: 1; }\n';
output += '  .swiper-slide > canvas.bg-canvas { position: absolute; inset: 0; z-index: 0; pointer-events: none; width: 100%; height: 100%; }\n';
output += '</style>\n';
output += '</head>\n';
output += '<body>\n';

// Swiper container
output += '<div class="swiper mySwiper">\n';
output += '  <div class="swiper-wrapper">\n';

// Process each page
let pageNameMap = {};
pages.forEach((p, idx) => {
  console.log('Processing page ' + idx + ': ' + p.file);
  let parts = extractParts(p.raw);

  // Combine styles
  let combinedCSS = parts.styles.join('\n');

  // Namespace CSS
  let namespacedCSS = namespaceCSS(combinedCSS, p.id);

  // Fix body content
  let bodyContent = parts.bodyContent.trim();

  // Fix positions
  bodyContent = fixFixedPosition(bodyContent);

  // Fix IDs in HTML
  bodyContent = fixIds(bodyContent, p.id);

  // Fix image paths in HTML
  const dirPrefix = p.images.length > 0 ? p.images[0] : null;
  bodyContent = fixImagePaths(bodyContent, dirPrefix);

  // Build the slide
  output += '\n    <!-- ===== PAGE ' + idx + ' ===== -->\n';
  output += '    <div class="swiper-slide ' + p.id + '">\n';
  output += '      <style>\n';
  output += namespacedCSS.split('\n').map(l => '        ' + l).join('\n');
  output += '\n      <\/style>\n';
  output += '      ' + bodyContent.split('\n').map(l => '      ' + l).join('\n') + '\n';
  output += '    </div>\n';
});

output += '  </div>\n'; // close swiper-wrapper
output += '  <div class="swiper-pagination"></div>\n'; // Add pagination element
output += '</div>\n'; // close swiper

// Scripts
output += '\n<script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"><\/script>\n';
output += '<script>\n';
output += '(function() {\n';

// Swiper initialization
output += '  var swiper = new Swiper(".mySwiper", {\n';
output += '    direction: "vertical",\n';
output += '    mousewheel: {\n';
output += '      sensitivity: 1,\n';
output += '      releaseOnEdges: true,\n';
output += '      forceToAxis: true\n';
output += '    },\n';
output += '    pagination: {\n';
output += '      el: ".swiper-pagination",\n';
output += '      clickable: true\n';
output += '    },\n';
output += '    on: {\n';
output += '      slideChange: function() {}\n';
output += '    }\n';
output += '  });\n\n';


// Extract and process each page's scripts
pages.forEach((p, idx) => {
  let parts = extractParts(p.raw);
  parts.scripts.forEach((script, sIdx) => {
    if (script.trim()) {
      output += '  // ===== Page ' + idx + ' Script ' + sIdx + ' =====\n';
      output += '  (function() {\n';

      // Process the script for ID references and other fixes
      let processed = script;

      // Fix common issues in scripts
      processed = processed.replace(/document\.addEventListener\(/g, 'window.addEventListener(');

      // Fix ID references - generic processor
      processed = processJS(processed, p.id);
      processed = fixSpecificJS(processed, p.id);

      // Fix JS image paths for page 0 (thumbnails are in 0/thumbnails/)
      if (idx === 0) {
        processed = processed.replace(/'thumbnails\//g, "'0/thumbnails/");
      }

      output += processed.split('\n').map(l => '    ' + l).join('\n');
      output += '\n  })();\n\n';
    }
  });
});

output += '})();\n';
output += '<\/script>\n';
output += '</body>\n';
output += '</html>\n';

// Write the output
const outputPath = path.join(DIR, 'merged.html');
fs.writeFileSync(outputPath, output, 'utf-8');
console.log('Written to ' + outputPath);
console.log('File size: ' + output.length + ' chars');

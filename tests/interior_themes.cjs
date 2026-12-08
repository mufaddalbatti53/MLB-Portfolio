const assert = require('node:assert/strict');

async function checkInteriorThemes(page) {
  const viewport = page.viewportSize();
  const originalMode = await page.locator('html').getAttribute('data-theme');
  const selectors = 'header,main,footer,h1,h2,.legal-layout,.legal-toc,.status-panel,.admin-login,.admin-card,.admin-stat,form,input,textarea,[data-theme-toggle]';
  try {
    for (const width of [360,768,1440]) {
      await page.setViewportSize({width,height:850});
      await page.evaluate(()=>window.MLBTheme.apply('dark'));
      let baseline;
      for (const [mode,color,label] of [['paper','#FAF6EC','Light'],['dusk','#1A1613','Dark'],['dark','#1D3A2E','Green']]) {
        await page.locator('[data-theme-toggle]').click();
        assert.equal(await page.locator('html').getAttribute('data-theme'),mode);
        assert.equal(await page.locator('[data-theme-caption]').textContent(),label);
        await page.evaluate(()=>document.fonts.ready);
        const result = await page.evaluate(selector=>{
          const root=document.documentElement;
          const nodes=[...document.querySelectorAll(selector)].filter(node=>node.getClientRects().length);
          return {
            bg:getComputedStyle(root).getPropertyValue('--bg').trim(),
            meta:document.querySelector('meta[name="theme-color"]').content,
            overflow:root.scrollWidth-innerWidth,
            bounds:nodes.map(node=>[node.id || node.tagName,node.offsetLeft,node.offsetTop,node.offsetWidth,node.offsetHeight])
          };
        },selectors);
        assert.equal(result.meta,color);
        assert.equal(result.bg,color);
        assert.ok(result.overflow<=1,page.url()+' overflow at '+width);
        if (baseline) assert.deepEqual(result.bounds,baseline,page.url()+' geometry at '+width+' in '+label);
        baseline=result.bounds;
      }
    }
  } finally {
    await page.evaluate(mode=>window.MLBTheme.apply(mode,true),originalMode);
    await page.setViewportSize(viewport);
  }
}

module.exports = {checkInteriorThemes};

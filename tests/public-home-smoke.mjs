import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const origin = 'https://24kariv.com/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [width,height] of [[320,720],[390,844]]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:width<760,reducedMotion:'reduce',locale:'de-DE'});
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on('pageerror',e => errors.push(e.name));
    console.log('Response', (await page.goto(origin,{waitUntil:'domcontentloaded',timeout:30000})).status());
    page.on('response',r=>{if(r.status()>=400 && r.url().startsWith(origin+'_next/image')) console.log('IMAGE_FAILED',r.status(),r.url().slice(0,160));});
    const hero = page.locator('[data-site-hero="home"]');
    await hero.getByRole('button',{name:'Diashow starten'}).waitFor();
    const decline = page.getByRole('button',{name:'Optionale Cookies ablehnen'});
    await decline.click();
    await decline.waitFor({state:'hidden'});
    await page.evaluate(()=>document.fonts.ready);
    assert.match(await hero.locator('h1').innerText(), /Royal Oak/);
    assert.doesNotMatch(await hero.innerText(), /Bestellanfragen sind unverbindlich|keine Zahlung fällig/);
    await hero.locator('img').first().evaluate(img=>img.decode());
    const checkLayout=async label=>{
      const metrics=await page.evaluate(()=>{
        const stage=document.querySelector('[data-site-hero="home"]');
        const h=stage.querySelector('h1').getBoundingClientRect();
        const nav=document.querySelector('nav.site-navigation').getBoundingClientRect();
        return {overflow:document.documentElement.scrollWidth-innerWidth, gap:Math.round(stage.getBoundingClientRect().top + window.scrollY - nav.bottom),scroll:Math.round(window.scrollY),titleTop:Math.round(h.top+window.scrollY),controls:Math.round(stage.querySelector('button').getBoundingClientRect().bottom)};
      });
      console.log('LAYOUT',width,label,JSON.stringify(metrics));
      if (label==='Royal Oak') {
        const report=await page.evaluate(()=>{
          const format=node=>[node.tagName,String(node.className).slice(0,90), Math.round(node.getBoundingClientRect().right), node.innerText?.slice(0,60)];
          const off=Array.from(document.body.querySelectorAll('*')).filter(node=>{
            if(node.getBoundingClientRect().right<=innerWidth+1 || node.closest('[data-brand-card]'))return false;
            for(let parent=node.parentElement;parent && parent!==document.body;parent=parent.parentElement) if(getComputedStyle(parent).overflowX!=='visible')return false;
            return true;
          }).map(format).slice(0,20);
          const clipped=[...document.querySelectorAll('h1,h2,h3,h4')].filter(node=>{
            const rect=node.getBoundingClientRect(),box=node.closest('a')?.getBoundingClientRect();
            return box && (rect.right>box.right-3 || rect.left<box.left || rect.top<box.top)
          }).map(format).slice(0,16);
          return {off,clipped};
        });
        console.log('NARROW_LAYOUT',width,JSON.stringify(report));
      }
      assert.ok(metrics.titleTop>90 && Math.abs(metrics.gap)<22,'Check header clearance');
    };
    await checkLayout('Royal Oak');
    const promos=page.getByRole('region',{name:'Kollektionen im Fokus'});
    await promos.scrollIntoViewIfNeeded();
    assert.equal(await promos.locator('a').count(),2);
    for (const picture of await promos.locator('img').all()) {
      await picture.scrollIntoViewIfNeeded();
      await picture.evaluate(img=>img.decode());
    }
    const rects=await promos.locator('a').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
    assert.equal(Math.abs(rects[0]-rects[1])<2,width>760);
    console.log('BANNERS',width,'both linked images loaded');
    if (width===1440) {
      await page.emulateMedia({reducedMotion:'no-preference'});
      await hero.scrollIntoViewIfNeeded();
      await page.mouse.move(0,0);
      await hero.getByRole('button',{name:'Diashow pausieren'}).waitFor();
      await hero.locator('h1').filter({hasText:'Submariner'}).waitFor();
      await hero.getByRole('button',{name:'Diashow pausieren'}).click();
      await hero.getByRole('button',{name:'Diashow starten'}).waitFor();
      console.log('AUTOPLAY and pause verified');
    }
    console.log('PAGE_ERRORS',width,errors.join(',')||'none');
    assert.equal(errors.length,0);
    const overflow = await page.evaluate(()=>[...document.querySelectorAll('h1,h2,h3,h4,nav,p')].filter(node=>node.scrollWidth>node.clientWidth+1 && node.getBoundingClientRect().width && !node.closest('[data-brand-card]')).map(node=>[node.innerText.slice(0,35),node.scrollWidth,node.clientWidth]).slice(0,18));
    console.log("TEXT_WIDTHS",width,JSON.stringify(overflow));
    await page.close();
  }
} finally { await browser.close(); }

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
 const banco=JSON.parse(
  fs.readFileSync('kiss/quiz_biblico.json','utf8'));

 const browser=await chromium.launch({headless:true});
 try {
  const context=await browser.newContext({
   viewport:{width:393,height:873},
   isMobile:true,
   hasTouch:true
  });

  const page=await context.newPage();
  const requests=[];
  const errors=[];
  page.on('request',r=>requests.push(r.url()));
  page.on('pageerror',e=>errors.push(e.message));

  await page.addInitScript(()=>{
   window.__printCalls=0;
   window.print=()=>window.__printCalls++;
  });

  await page.goto('http://127.0.0.1:8765/');
  await page.locator('a[href="kiss/index.html"]').click();

  const t=id=>page.getByTestId(id);
  const visible=async id=>t(id).waitFor({state:'visible'});
  const hidden=async id=>t(id).waitFor({state:'hidden'});

  await visible('book-select');

  const options=await t('book-select')
   .locator('option').allTextContents();

  for(const livro of banco.livros)
   assert.ok(options.some(v=>v.trim()===livro.nome));

  await hidden('certificate-request');
  await hidden('certificate');

  const livro=banco.livros[0];
  const iniciar=async()=>{
   await t('book-select').selectOption({label:livro.nome});
   await t('start').click();
  };

  await iniciar();
  await t('answer-'+livro.perguntas[0].correta).click();
  await t('confirm').click();
  await hidden('certificate-request');

  await page.reload();
  await visible('book-select');
  await hidden('certificate-request');
  await hidden('certificate');

  await iniciar();

  for(const [i,p] of livro.perguntas.entries()){
   const errada='ABCD'.split('').find(x=>x!==p.correta);

   if(i===0){
    await t('answer-'+errada).click();
    await t('change').click();
   }

   await t('answer-'+(i===1?errada:p.correta)).click();
   await t('confirm').click();

   if(i<29) await hidden('certificate-request');

   await t('next').click();
  }

  await visible('certificate-request');
  await hidden('certificate');

  await t('certificate-request').click();

  const nome='Aluno <b>Teste</b>';
  await t('name').fill(nome);
  await t('issue').click();

  await visible('certificate');

  assert.equal(
   (await t('certificate-name').innerText()).trim(),nome);

  assert.match(
   await t('certificate-score').innerText(),
   /29\s*\/\s*30/);

  await t('print').click();
  assert.equal(
   await page.evaluate(()=>window.__printCalls),1);

  await page.emulateMedia({media:'print'});
  await hidden('app-controls');
  await visible('certificate');

  await page.emulateMedia({media:'screen'});

  assert.equal(await page.evaluate(
   ()=>localStorage.length),0);

  assert.equal(await page.evaluate(
   ()=>sessionStorage.length),0);

  assert.equal((await context.cookies()).length,0);
  assert.equal((await page.evaluate(
   ()=>indexedDB.databases())).length,0);

  await page.reload();
  await hidden('certificate-request');
  await hidden('certificate');

  assert.deepEqual(errors,[]);

  for(const u of requests)
   assert.equal(
    new URL(u).origin,'http://127.0.0.1:8765');

  console.log('KISS: NAVEGADOR E CERTIFICADO APROVADOS.');
 } finally {
  await browser.close();
 }
})().catch(e=>{
 console.error(e);
 process.exitCode=1;
});

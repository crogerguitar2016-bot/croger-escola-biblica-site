const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const banco = JSON.parse(
 fs.readFileSync('kiss/quiz_biblico.json','utf8'));

const URL = 'http://127.0.0.1:8765/kiss/index.html';
const KEY = 'croger.kiss.v1';

(async()=>{
 const browser=await chromium.launch();
 try {
  const ctx=await browser.newContext({
   viewport:{width:393,height:873},
   isMobile:true,
   hasTouch:true,
   timezoneId:'America/Fortaleza',
   acceptDownloads:true
  });

  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);

  const errors=[];
  const requests=[];

  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  page.on('dialog',d=>d.accept());

  const t=id=>page.getByTestId(id);

  const show=id=>t(id).waitFor({state:'visible'});
  const hide=id=>t(id).waitFor({state:'hidden'});
  const click=id=>t(id).click();

  const text=async id=>
   (await t(id).innerText()).trim();

  const livro=banco.livros[0];

  async function responder(letra){
   await click('answer-'+letra);
   await click('confirm');
   await click('next');
  }

  async function progresso(xp,moedas,pending,books){
   await click('menu-home');
   await click('menu-progress');
   assert.equal(await text('progress-xp'),String(xp));
   assert.equal(await text('progress-coins'),String(moedas));
   assert.equal(await text('progress-pending'),String(pending));
   assert.equal(await text('progress-books'),books);
  }

  await page.goto(URL);
  await show('book-select');

  await page.evaluate(()=>{
   localStorage.setItem('outro_app_teste','preservar');
  });

  await t('save-local').check();

  await t('book-select').selectOption({
   label:livro.nome
  });

  await click('start');

  await responder(livro.perguntas[0].correta);

  const antes=await text('question-key');

  await page.reload();
  await click('menu-continue');

  assert.equal(await text('question-key'),antes);

  await hide('certificate-request');

  for(let i=1;i<30;i++){
   const p=livro.perguntas[i];
   const letra=i===1
    ? [...'ABCD'].find(x=>x!==p.correta)
    : p.correta;
   await responder(letra);
  }

  await show('certificate-request');
  await click('certificate-request');

  const nome='Estudante <b>Teste</b>';

  await t('name').fill(nome);
  await click('issue');

  await show('certificate');

  assert.equal(
   await text('certificate-name'),nome);

  assert.match(
   await text('certificate-score'),/29\s*\/\s*30/);

  await progresso(290,29,1,'1/66');

  assert.equal(
   await text('progress-learned'),'29/1980');

  await click('menu-home');
  await click('menu-review');

  await responder(livro.perguntas[1].correta);

  await progresso(300,30,0,'1/66');

  assert.equal(
   await text('progress-learned'),'30/1980');

  await page.reload();

  await click('menu-achievements');
  await click('achievement-1');
  await show('certificate-request');

  await click('menu-home');

  const downloading=page.waitForEvent('download');
  await click('backup-export');

  const download=await downloading;

  const data=fs.readFileSync(await download.path());

  assert.ok(data.length>0 && data.length<=524288);
  assert.ok(data.toString().includes('CROGER_KISS_V1'));

  await click('reset-local');

  assert.equal(
   await page.evaluate(k=>localStorage.getItem(k),KEY),
   null);

  assert.equal(await page.evaluate(
   ()=>localStorage.getItem('outro_app_teste')),
   'preservar');

  await t('backup-import').setInputFiles({
   name:'kiss-backup.json',
   mimeType:'application/json',
   buffer:data
  });

  await progresso(300,30,0,'1/66');

  await click('menu-home');

  const saved=await page.evaluate(
   k=>localStorage.getItem(k),KEY);

  assert.ok(saved);

  await t('backup-import').setInputFiles({
   name:'invalido.json',
   mimeType:'application/json',
   buffer:Buffer.from('{"invalid":true}')
  });

  await page.waitForFunction(()=>{
   const n=document.querySelector(
    '[data-testid="backup-status"]');
   return n?.textContent.includes('Importacao rejeitada');
  });

  assert.equal(
   await page.evaluate(k=>localStorage.getItem(k),KEY),
   saved);

  await click('menu-daily');

  const ids=new Set();

  for(let i=0;i<10;i++){
   const id=await text('question-key');
   assert.ok(!ids.has(id));
   ids.add(id);
   await responder('A');
  }

  assert.equal(ids.size,10);
  await hide('certificate-request');

  await page.reload();

  await click('menu-daily');

  assert.equal(
   await text('question-key'),[...ids][0]);

  assert.equal((await ctx.cookies()).length,0);

  assert.deepEqual(errors,[]);

  for(const u of requests){
   const parsed=new URL(u);
   assert.equal(parsed.origin,'http://127.0.0.1:8765');
  }

  const isolated=await browser.newContext();
  const second=await isolated.newPage();

  await second.addInitScript(()=>{
   Object.defineProperty(window,'localStorage',{
    get(){throw new Error('Armazenamento indisponivel')}
   });
  });

  await second.goto(URL);
  await second.getByTestId('book-select')
   .waitFor({state:'visible'});

  await isolated.close();

  console.log(
   'KISS COMPLETO: RETOMADA, REVISAO, XP, CERTIFICADO, '+
   'BACKUP, PRIVACIDADE E DESAFIO APROVADOS.'
  );

 }finally{
  await browser.close();
 }
})().catch(e=>{
 console.error(e);
 process.exitCode=1;
});

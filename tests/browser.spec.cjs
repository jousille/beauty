const {test,expect}=require('@playwright/test');
test('startup, cosmetic purchase, persistence, search and favorites',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Косметичка'}).click();
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Тестовый крем');
 await page.locator('[name=brand]').fill('Test Brand');
 await page.getByText('Покупка и срок годности',{exact:true}).click();
 await page.locator('[name=purchase]').fill('2026-12-01');
 await page.locator('[name=price]').fill('1200');
 await page.locator('[name=favorite]').check();
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.locator('#screen')).toContainText('Тестовый крем');
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('#nav').getByRole('button',{name:'Поиск'}).click();
 await page.locator('[name=q]').fill('Test Brand');
 await expect(page.locator('#screen')).toContainText('Тестовый крем');
 await page.locator('#nav').getByRole('button',{name:'Избранное'}).click();
 await expect(page.locator('#screen')).toContainText('Тестовый крем');
 await page.getByRole('button',{name:'Купить снова'}).click();
 await expect.poll(()=>page.evaluate(async()=> (await BeautyStorage.get('beauty-passport.wishes.v1')||[]).length)).toBe(1);
 expect(errors).toEqual([]);
});
test('all main modules open without runtime errors',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080');
 for(const name of ['Косметичка','Процедуры','Хочу купить','Вдохновение','Расходы','Мой цикл']){
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:name}).click();
 await expect(page.locator('#screen h2').first()).toBeVisible();
 await page.locator('#nav').getByRole('button',{name:'Главная'}).click();
 }
 for(const name of ['Календарь','Добавить','Поиск','Избранное']){
 await page.locator('#nav').getByRole('button',{name,exact:true}).click();
 await expect(page.locator('#screen h2').first()).toBeVisible();
 }
 expect(errors).toEqual([]);
});

test('expense history survives source deletion and price correction',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 const p={id:'test-product',name:'Крем',category:'Уход за лицом',purchase:'2026-12-01',price:1200,status:'Использую'};
 await saveProducts([p]);
 const first=expenseRows().reduce((s,x)=>s+x.price,0);
 await saveProducts([{...p,price:1500}]);
 const corrected=expenseRows().reduce((s,x)=>s+x.price,0);
 await saveProducts([]);
 return {first,corrected,deleted:expenseRows().reduce((s,x)=>s+x.price,0)};
 });
 expect(result).toEqual({first:1200,corrected:1500,deleted:1500});
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>expenseRows().reduce((s,x)=>s+x.price,0))).toBe(1500);
});
test('selective encrypted restore preserves unrelated records',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 const pk='beauty-passport.products.v1',wk='beauty-passport.wishes.v1';
 await BeautyStorage.batch([[pk,[{id:'p',name:'Крем'}]],[wk,[{id:'w',name:'Помада'}]]]);
 const blob=await BeautyBackup.create('test-password-123',[pk]);
 await BeautyStorage.batch([[pk,[]],[wk,[{id:'w2',name:'Новая помада'}]]]);
 const data=await BeautyBackup.read(blob,'test-password-123');
 await BeautyStorage.batch(data.entries);
 return {products:await BeautyStorage.get(pk),wishes:await BeautyStorage.get(wk)};
 });
 expect(result.products).toEqual([{id:'p',name:'Крем'}]);
 expect(result.wishes).toEqual([{id:'w2',name:'Новая помада'}]);
});
test('mobile navigation fits narrow viewport',async({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 for(const name of ['Главная','Календарь','Добавить','Поиск','Избранное']){
 await page.locator('#nav').getByRole('button',{name,exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
 }
});

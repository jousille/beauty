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

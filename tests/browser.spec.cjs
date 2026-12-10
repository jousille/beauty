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

test('planned procedure is not an expense and completed history survives deletion',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 const p={id:'proc',name:'Маникюр',type:'Салон',master:'Анна',interval:21,history:[],appointments:[{id:'a',date:'2026-12-01',master:'Анна'}]};
 await saveProcedures([p]);
 const planned=expenseRows().length;
 await saveProcedures([{...p,appointments:[],history:[{id:'h',date:'2026-12-01',price:2500,master:'Анна'}]}]);
 const completed=expenseRows().reduce((s,x)=>s+x.price,0);
 const master=procedureList[0].history[0].master;
 await saveProcedures([]);
 return {planned,completed,master,retained:expenseRows().reduce((s,x)=>s+x.price,0)};
 });
 expect(result).toEqual({planned:0,completed:2500,master:'Анна',retained:2500});
});
test('repurchase history counts both purchases without duplicate product',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 const p={id:'p',name:'Крем',category:'Уход за лицом',purchase:'2026-11-01',price:1000,status:'Закончилось'};
 await saveProducts([p]);
 wishes=[{id:'w',productId:'p',name:'Крем',shopping:true}];
 await BeautyStorage.set(wishKey,wishes);
 purchaseWish(wishes[0]);
 });
 await page.locator('[name=date]').fill('2026-12-01');
 await page.locator('[name=price]').fill('1500');
 await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].purchases?.length)).toBe(2);
 expect(await page.evaluate(()=>({count:products.length,total:expenseRows().reduce((s,x)=>s+x.price,0),archived:wishes[0].archived}))).toEqual({count:1,total:2500,archived:true});
});
test('deleting reference preserves procedure and reference name',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 await saveReferences([{id:'ref',name:'Розовый маникюр',collection:'Маникюр'}]);
 await saveProcedures([{id:'p',name:'Маникюр',type:'Салон',history:[{id:'h',date:'2026-12-01',reference:'ref'}],appointments:[]}]);
 await saveReferences([]);
 return procedureList[0].history[0];
 });
 expect(result.reference).toBe('');
 expect(result.referenceName).toBe('Розовый маникюр');
});

test('cycle form rejects overlapping dates and persists valid record',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>cycleForm());
 await page.locator('[name=start]').fill('2026-01-01');
 await page.locator('[name=end]').fill('2026-01-05');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>cycles.length)).toBe(1);
 await page.evaluate(()=>cycleForm());
 await page.locator('[name=start]').fill('2026-01-03');
 await page.locator('[name=end]').fill('2026-01-06');
 const dialog=page.waitForEvent('dialog');
 const click=page.getByRole('button',{name:'Сохранить',exact:true}).click();
 const d=await dialog;expect(d.message()).toContain('пересекается');await d.accept();await click;
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>cycles.length)).toBe(1);
});
test('hidden module stays hidden after reload without deleting data',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'p',name:'Крем',status:'Использую'}]);go('settings-modules')});
 await page.getByLabel('Косметичка',{exact:true}).uncheck();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await expect(page.locator('.tile').filter({hasText:'Косметичка'})).toHaveCount(0);
 expect(await page.evaluate(()=>products.length)).toBe(1);
});
test('category rename updates products, wishes and manual expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 products=[{id:'p',name:'Крем',category:'Старая'}];wishes=[{id:'w',name:'Крем',category:'Старая'}];manualExpenses=[{id:'e',name:'Покупка',category:'Старая'}];
 await updateCategories([...defaultCategories,'Новая'],[],'Старая','Новая');
 return [products[0].category,wishes[0].category,manualExpenses[0].category];
 });
 expect(result).toEqual(['Новая','Новая','Новая']);
});
test('expiry reminder respects preference and hidden module',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'p',name:'Тестовый крем',status:'Использую',expiry:localDay()}]);notificationPrefs=[{id:'expiry',name:'Срок годности',enabled:true,days:7}];go('home')});
 await expect(page.getByText('Тестовый крем · срок годности',{exact:true})).toBeVisible();
 await page.evaluate(()=>{hidden=['cosmetics'];go('home')});
 await expect(page.getByText('Тестовый крем · срок годности',{exact:true})).toHaveCount(0);
});

test('rescheduling updates existing appointment without expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{const p={id:'p',name:'Маникюр',type:'Салон',history:[],appointments:[{id:'a',date:'2026-12-12',time:'14:30',master:'Анна'}]};await saveProcedures([p]);procedureEvent(p,p.appointments[0],true)});
 await page.locator('[name=date]').fill('2026-12-15');
 await page.locator('[name=time]').fill('16:00');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>procedureList[0].appointments[0].date)).toBe('2026-12-15');
 expect(await page.evaluate(()=>({count:procedureList[0].appointments.length,id:procedureList[0].appointments[0].id,time:procedureList[0].appointments[0].time,expenses:expenseRows().length}))).toEqual({count:1,id:'a',time:'16:00',expenses:0});
});
test('editing completed procedure corrects expense and preserves existing photo',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{const p={id:'p',name:'Маникюр',type:'Салон',master:'Новый мастер',interval:21,appointments:[],history:[{id:'h',date:'2026-01-01',price:2500,master:'Анна',photo:'data:image/png;base64,iVBORw0KGgo='}]};await saveProcedures([p]);procedureEvent(p,null,false,p.history[0])});
 await expect(page.locator('[name=price]')).toHaveValue('2500');
 await page.locator('[name=price]').fill('2800');
 await page.locator('[name=date]').fill('2026-01-02');
 await expect(page.getByRole('button',{name:'Удалить фото',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>procedureList[0].history[0].price)).toBe(2800);
 expect(await page.evaluate(()=>({count:procedureList[0].history.length,id:procedureList[0].history[0].id,photo:procedureList[0].history[0].photo,master:procedureList[0].master,total:expenseRows().reduce((s,x)=>s+x.price,0),next:procedureDates(procedureList[0]).next}))).toEqual({count:1,id:'h',photo:'data:image/png;base64,iVBORw0KGgo=',master:'Новый мастер',total:2800,next:'2026-01-23'});
});

test('cosmetic search reset and archive restoration',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'p',name:'Крем',status:'Использую',category:'Другое',created:1},{id:'q',name:'Помада',status:'Закончилось',category:'Другое',created:2}]);go('cosmetics')});
 await page.locator('[name=q]').fill('несуществующее');
 await expect(page.locator('.cosmetic-card')).toHaveCount(0);
 await page.getByText('Фильтры и сортировка',{exact:true}).click();
 await page.getByRole('button',{name:'Сбросить',exact:true}).click();
 await expect(page.locator('.cosmetic-card')).toHaveCount(1);
 await page.getByRole('button',{name:'Архив',exact:true}).click();
 await page.getByRole('button',{name:'Помада',exact:true}).click();
 await page.locator('[name=status]').selectOption('Использую');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products.find(p=>p.id==='q').status)).toBe('Использую');
 await page.getByRole('button',{name:'Мои средства',exact:true}).click();
 await expect(page.locator('.cosmetic-card')).toHaveCount(2);
});
test('deleting product unlinks travel and wishlist records',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 await saveProducts([{id:'p',name:'Крем',status:'Закончилось'}]);
 wishes=[{id:'w',name:'Крем',productId:'p'}];trips=[{id:'t',name:'Поездка',items:[{id:'p',checked:true}]}];
 await saveProducts([]);
 return {wish:wishes[0],trip:trips[0]};
 });
 expect(result.wish.productId).toBeNull();
 expect(result.trip.items).toEqual([]);
});

test('minimal cosmetic entry and photo replacement and removal',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>editProduct());
 await page.locator('[name=name]').fill('Крем');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products.length)).toBe(1);
 await page.evaluate(()=>editProduct(products[0]));
 await page.locator('summary').filter({hasText:'Фото или скриншот'}).click();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
 await page.locator('[name=photo]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:png});
 await expect(page.locator('.product-crop canvas')).toBeVisible();
 await page.getByRole('button',{name:'Готово',exact:true}).click();
 await expect(page.locator('.product-photo')).toBeVisible();
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].photo.startsWith('data:image/jpeg'))).toBe(true);
 expect(await page.evaluate(async()=>{const img=new Image();img.src=products[0].photo;await img.decode();return [img.naturalWidth,img.naturalHeight]})).toEqual([800,800]);
 await page.evaluate(()=>editProduct(products[0]));
 await page.locator('[name=photo]').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:png});
 await page.getByRole('button',{name:'Убрать фото',exact:true}).click();
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].photo)).toBe('');
});
test('travel list rename and packed state survive reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'p',name:'Крем',status:'Использую'},{id:'q',name:'Тушь',status:'Использую'}]);go('travel')});
 await page.locator('[name=name]').fill('Отпуск');
 await page.getByRole('button',{name:'Создать список'}).click();
 await page.getByRole('button',{name:'+ Добавить средства',exact:true}).click();
 await page.getByRole('checkbox',{name:'Крем',exact:true}).check();
 await page.getByRole('checkbox',{name:'Тушь',exact:true}).check();
 await page.getByRole('button',{name:'Сохранить состав'}).click();
 await page.getByRole('checkbox',{name:'Упаковано: Крем'}).check();
 await expect.poll(()=>page.evaluate(()=>trips[0].items[0].checked)).toBe(true);
 page.once('dialog',d=>d.accept('Море'));
 await page.getByRole('button',{name:'Переименовать',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>trips[0].name)).toBe('Море');
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('travel'));
 await page.locator('.trip-overview').filter({hasText:'Море'}).click();
 await expect(page.getByRole('checkbox',{name:'Упаковано: Крем'})).toBeChecked();
 await page.getByRole('button',{name:'Удалить: Крем',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>trips[0].items.length)).toBe(1);
 await expect(page.getByRole('checkbox',{name:'Упаковано: Крем'})).toHaveCount(0);
 await expect(page.getByRole('checkbox',{name:'Упаковано: Тушь'})).toBeVisible();
 expect(await page.evaluate(()=>products.length)).toBe(2);
 await page.getByRole('button',{name:'+ Добавить средства',exact:true}).click();
 await expect(page.getByRole('checkbox',{name:'Тушь',exact:true})).toBeChecked();
 await expect(page.getByRole('checkbox',{name:'Крем',exact:true})).not.toBeChecked();
});
test('cosmetics sorted by expiry with undated products last',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'a',name:'Без даты',status:'Использую',created:3},{id:'b',name:'Позже',status:'Использую',expiry:'2027-03-01',created:2},{id:'c',name:'Раньше',status:'Использую',expiry:'2027-01-01',created:1}]);go('cosmetics')});
 await page.getByText('Фильтры и сортировка',{exact:true}).click();
 await page.locator('[name=o]').selectOption('expiry');
 await expect(page.locator('.cosmetic-name')).toHaveText(['Раньше','Позже','Без даты']);
});

test('wishlist shopping selection and sharing excludes archived and optional details',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveList(wishKey,[{id:'a',name:'Крем',price:'1200',shopping:true,link:'https://example.com/cream',priority:'Высокий'},{id:'b',name:'Помада',price:'900',shopping:false},{id:'c',name:'Архивное средство',archived:true}]);go('wishlist')});
 await page.getByRole('button',{name:'Купить',exact:true}).click();
 await expect(page.locator('.wish-card')).toHaveCount(1);
 await page.getByRole('button',{name:'Поделиться списком'}).click();
 const preview=page.locator('textarea[readonly]');
 await expect(preview).toHaveValue(/Крем/);
 await expect(preview).not.toHaveValue(/Помада|Архивное средство/);
 await page.locator('[name=prices]').uncheck();
 await page.locator('[name=links]').uncheck();
 await expect(preview).not.toHaveValue(/1200|1.200|example.com/);
 await page.getByRole('button',{name:'Выбрать все',exact:true}).click();
 await expect(preview).toHaveValue(/Помада/);
 await expect(preview).not.toHaveValue(/Архивное средство/);
});
test('wishlist print content respects selected items and privacy options',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{window.print=()=>{};printWishList([{name:'Помада',brand:'Brand',shade:'01',price:'999',link:'https://example.com',notes:'Личное'}],false,false)});
 await expect(page.locator('.wish-print')).toContainText('Помада');
 await expect(page.locator('.wish-print')).not.toContainText(/999|example.com|Личное/);
});

test('wishlist item keeps its photo and priority through editing and archiving',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 const wishlistTile=page.locator('.tile').filter({hasText:'Хочу купить'});
 const card=page.locator('.wish-card');
 const save=page.getByRole('button',{name:'Сохранить',exact:true});
 await wishlistTile.click();
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Вишнёвая помада');
 await page.locator('[name=priority]').selectOption('Высокий');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
 await page.locator('[name=photo]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:png});
 await page.getByRole('button',{name:'Готово',exact:true}).click();
 await save.click();
 await expect(card.getByText('Высокий приоритет',{exact:true})).toBeVisible();

 await page.reload();
 await wishlistTile.click();
 const photo=card.getByRole('img',{name:'Вишнёвая помада'});
 await expect(photo).toHaveJSProperty('naturalWidth',800);
 await expect(card.getByText('Высокий приоритет',{exact:true})).toBeVisible();
 await card.getByRole('button',{name:'Вишнёвая помада',exact:true}).click();
 await expect(page.locator('[name=priority]')).toHaveValue('Высокий');
 await page.locator('[name=priority]').selectOption('Низкий');
 await save.click();
 await expect(card.getByText('Высокий приоритет',{exact:true})).toHaveCount(0);
 await expect(photo).toHaveJSProperty('naturalWidth',800);

 await card.locator('.product-menu summary').click();
 await card.getByRole('button',{name:'В архив',exact:true}).click();
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'Архив',exact:true}).click();
 await expect(photo).toBeVisible();
 await card.locator('.product-menu summary').click();
 await card.getByRole('button',{name:'Вернуть',exact:true}).click();
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'Все желания',exact:true}).click();
 await card.getByRole('button',{name:'Вишнёвая помада',exact:true}).click();
 await expect(page.locator('[name=priority]')).toHaveValue('Низкий');
 await page.getByRole('button',{name:'Убрать фото',exact:true}).click();
 await save.click();
 await expect(card).toHaveCount(1);
 await expect(photo).toHaveCount(0);
 await card.locator('.product-menu summary').click();
 await card.getByRole('button',{name:'В архив',exact:true}).click();
 await expect(card).toHaveCount(0);
 await page.getByRole('button',{name:'Архив',exact:true}).click();
 await expect(card).toHaveCount(1);
 await expect(photo).toHaveCount(0);
 page.once('dialog',dialog=>dialog.accept());
 await card.locator('.product-menu summary').click();
 await card.getByRole('button',{name:'Удалить',exact:true}).click();
 await expect(card).toHaveCount(0);
});

test('shopping estimates include only active shopping items and stay out of actual expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
  await saveList(wishKey,[
   {id:'cream',name:'Крем',price:'1200.50',shopping:true},
   {id:'lipstick',name:'Помада',price:'299.50',shopping:true},
   {id:'serum',name:'Сыворотка',price:'',shopping:true},
   {id:'perfume',name:'Аромат',price:'3000',shopping:false},
   {id:'archived',name:'Архивное средство',price:'5000',shopping:true,archived:true},
  ]);
 });
 const home=page.locator('#nav').getByRole('button',{name:'Главная',exact:true});
 const wishlistTile=page.locator('.tile').filter({hasText:'Хочу купить'});
 const expensesTile=page.locator('.tile').filter({hasText:'Расходы'});
 const shopping=page.getByRole('button',{name:'Купить',exact:true});
 const cards=page.locator('.wish-card');
 const summary=page.locator('.wish-summary');
 const total=summary.getByRole('heading');
 const expenseTotal=page.locator('.expense-hero').getByRole('heading');
 const allTime=page.getByRole('button',{name:'Всё время',exact:true});

 await wishlistTile.click();
 await shopping.click();
 await expect(cards.locator('.cosmetic-name')).toHaveText(['Крем','Помада','Сыворотка']);
 await expect(total).toHaveText('1 500,00 ₽');
 await expect(summary).toContainText('3 позиций · 1 без цены');
 await cards.filter({hasText:'Помада'}).getByRole('button',{name:'Убрать из покупок',exact:true}).click();
 await expect(total).toHaveText('1 200,50 ₽');
 await expect(summary).toContainText('2 позиций · 1 без цены');

 await home.click();
 await expensesTile.click();
 await allTime.click();
 await expect(expenseTotal).toHaveText('0,00 ₽');
 await expect(page.locator('.expense-entry')).toHaveCount(0);

 await home.click();
 await wishlistTile.click();
 await shopping.click();
 await cards.filter({hasText:'Крем'}).getByRole('button',{name:'Куплено',exact:true}).click();
 await page.locator('[name=price]').fill('950');
 await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect(cards.locator('.cosmetic-name')).toHaveText(['Сыворотка']);
 await expect(total).toHaveText('—');

 await home.click();
 await expensesTile.click();
 await allTime.click();
 await expect(expenseTotal).toHaveText('950,00 ₽');
 const entry=page.locator('.expense-entry');
 await expect(entry).toHaveCount(1);
 await expect(entry).toContainText('Крем');
});

test('inspiration saves a photographed reference, filters collections and preserves a link after photo removal',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 const tile=page.locator('.tile').filter({hasText:'Вдохновение'});
 const add=page.getByRole('button',{name:'+ Добавить',exact:true});
 const save=page.getByRole('button',{name:'Сохранить',exact:true});
 const cards=page.locator('.mood-card');
 const source='https://example.com/makeup';
 await tile.click();
 await add.click();
 await page.locator('[name=name]').fill('Вишнёвый макияж');
 await page.locator('[name=custom]').fill('Вечерние образы');
 await page.locator('[name=link]').fill(source);
 await page.locator('[name=notes]').fill('Матовая помада');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
 await page.locator('[name=photo]').setInputFiles({name:'makeup.png',mimeType:'image/png',buffer:png});
 await expect(page.getByRole('img',{name:'Референс',exact:true})).toBeVisible();
 await expect(save).toBeEnabled();
 await save.click();
 await expect(cards).toHaveCount(1);

 await add.click();
 await page.locator('[name=name]').fill('Короткое каре');
 await page.locator('[name=collection]').selectOption('Причёски');
 await page.locator('[name=link]').fill('https://example.com/hair');
 await save.click();
 await expect(cards).toHaveCount(2);

 await page.reload();
 await tile.click();
 const collection=page.getByRole('button',{name:'Вечерние образы',exact:true});
 await collection.click();
 await expect(collection).toHaveAttribute('aria-pressed','true');
 await expect(cards).toHaveCount(1);
 const openReference=page.getByRole('button',{name:'Открыть Вишнёвый макияж',exact:true});
 await openReference.click();
 const detail=page.locator('.mood-detail');
 const photo=detail.getByRole('img',{name:'Вишнёвый макияж'});
 const link=detail.getByRole('link',{name:'Открыть источник'});
 await expect(photo).toHaveJSProperty('naturalWidth',1);
 await expect(detail).toContainText('Матовая помада');
 await expect(link).toHaveAttribute('href',source);

 await page.getByRole('button',{name:'Редактировать',exact:true}).click();
 await page.locator('[name=notes]').fill('Вишнёвая помада без блеска');
 await page.getByRole('button',{name:'Убрать фото',exact:true}).click();
 await save.click();
 await expect(cards).toHaveCount(1);
 await expect(cards).toContainText('Сохранённая ссылка');
 await openReference.click();
 await expect(photo).toHaveCount(0);
 await expect(link).toHaveAttribute('href',source);
 await expect(detail).toContainText('Вишнёвая помада без блеска');

 page.once('dialog',dialog=>dialog.accept());
 await detail.getByRole('button',{name:'Удалить',exact:true}).click();
 await expect(collection).toHaveCount(0);
 await expect(cards).toHaveCount(1);
 await expect(cards).toContainText('Короткое каре');
});

test('collection rename and removal preserve references and persist after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 const tile=page.locator('.tile').filter({hasText:'Вдохновение'});
 await tile.click();
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Образ');
 await page.locator('[name=custom]').fill('Вечер');
 await page.locator('[name=link]').fill('https://example.com/look');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.getByRole('button',{name:'Вечер',exact:true}).click();
 const manage=page.getByRole('button',{name:'Управление коллекциями',exact:true});
 await manage.click();
 const evening=page.locator('details.collection-row').filter({hasText:'Вечер'});
 await expect(evening.locator('[name=name]')).toBeHidden();
 await evening.locator('summary').click();
 await evening.locator('[name=name]').fill('Праздник');
 await page.getByRole('button',{name:'Переименовать',exact:true}).click();
 await expect(page.getByRole('button',{name:'Праздник',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Все образы',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.reload();
 await tile.click();
 await manage.click();
 const general=page.locator('section.collection-row').filter({hasText:'Общее'});
 await expect(general).toBeVisible();
 await expect(general.getByRole('button')).toHaveCount(0);
 await page.locator('details.collection-row').filter({hasText:'Праздник'}).locator('summary').click();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Удалить коллекцию',exact:true}).click();
 await expect(page.getByRole('button',{name:'Общее',exact:true})).toBeVisible();
 await page.reload();
 await tile.click();
 await page.getByRole('button',{name:'Общее',exact:true}).click();
 await page.getByRole('button',{name:'Открыть Образ',exact:true}).click();
 await expect(page.getByRole('link',{name:'Открыть источник'})).toHaveAttribute('href','https://example.com/look');
});

test('manual expenses support editing, deletion and period totals',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await page.locator('.tile').filter({hasText:'Расходы'}).click();
 const total=page.locator('.expense-hero h2');
 const add=page.getByRole('button',{name:'+ Добавить',exact:true});
 for(const [name,date,price] of [['Крем','2025-01-15','100.15'],['Маска','2025-02-15','200.25']]){
  await add.click();
  await page.locator('[name=name]').fill(name);
  await page.locator('[name=date]').fill(date);
  await page.locator('[name=price]').fill(price);
  await page.getByRole('button',{name:'Сохранить',exact:true}).click();
  await expect(add).toBeVisible();
 }
 await page.getByRole('button',{name:'Всё время',exact:true}).click();
 await expect(total).toHaveText('300,40 ₽');
 await page.getByRole('button',{name:'Год',exact:true}).click();
 await page.locator('[name=period]').fill('2025');
 await page.locator('[name=period]').dispatchEvent('change');
 await expect(total).toHaveText('300,40 ₽');
 await page.getByRole('button',{name:'Месяц',exact:true}).click();
 await page.locator('[name=period]').fill('2025-01');
 await page.locator('[name=period]').dispatchEvent('change');
 await expect(total).toHaveText('100,15 ₽');
 await page.locator('.expense-entry').getByRole('button',{name:'Редактировать',exact:true}).click();
 await page.locator('[name=price]').fill('50.05');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(total).toHaveText('50,05 ₽');
 page.once('dialog',d=>d.accept());
 await page.locator('.expense-entry').getByRole('button',{name:'Удалить',exact:true}).click();
 await expect(total).toHaveText('0,00 ₽');
 await page.getByRole('button',{name:'Всё время',exact:true}).click();
 await expect(total).toHaveText('200,25 ₽');
});

test('undated purchases appear only in all-time totals and open their exact source',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 await saveProducts([{id:'undated',name:'Крем без даты',category:'Уход за лицом',purchase:'',price:125.50,status:'Использую'},{id:'dated',name:'Маска',category:'Уход за лицом',purchase:localDay(),price:200,status:'Использую'}]);
 });
 await page.locator('.tile').filter({hasText:'Расходы'}).click();
 const total=page.locator('.expense-hero h2');
 await expect(total).toHaveText('200,00 ₽');
 await expect(page.getByText('Расходы без даты учитываются только за всё время.')).toBeVisible();
 await page.getByRole('button',{name:'Год',exact:true}).click();
 await expect(total).toHaveText('200,00 ₽');
 await page.getByRole('button',{name:'Всё время',exact:true}).click();
 await expect(total).toHaveText('325,50 ₽');
 await page.locator('.expense-entry').filter({hasText:'Крем без даты'}).getByRole('button',{name:'Открыть источник',exact:true}).click();
 await expect(page.locator('[name=name]')).toHaveValue('Крем без даты');
});
test('procedure expense opens the exact completed visit',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 await saveProcedures([{id:'p',name:'Маникюр',type:'Салон',appointments:[],history:[{id:'a',date:'2025-01-01',price:1000,notes:'Первая запись'},{id:'b',date:'2025-02-01',price:2000,notes:'Вторая запись'}]}]);
 go('expenses');
 });
 await page.getByRole('button',{name:'Всё время',exact:true}).click();
 await page.locator('.expense-entry').filter({hasText:'01.02.2025'}).getByRole('button',{name:'Открыть источник',exact:true}).click();
 await expect(page.locator('[name=price]')).toHaveValue('2000');
 await expect(page.locator('[name=notes]')).toHaveValue('Вторая запись');
});

test('cycle averages, leap day and expired forecast',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>saveCycles([{id:'a',start:'2024-02-27',end:'2024-03-02'},{id:'b',start:'2024-03-26',end:'2024-03-29'}]));
 await expect(page.locator('.cycle-summary')).toContainText('28 дн.');
 await expect(page.locator('.cycle-summary')).toContainText('4,5 дн.');
 await expect(page.locator('.cycle-summary')).toContainText('Прогноз прошёл');
 await page.locator('[name=month]').fill('2024-02');
 await page.locator('[name=month]').dispatchEvent('change');
 await expect(page.locator('[aria-label="2024-02-29 — отмечено"]')).toBeVisible();
});
test('quick cycle start and end persist after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Мой цикл'}).click();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Отметить начало сегодня',exact:true}).click();
 await expect(page.getByRole('button',{name:'Отметить окончание сегодня',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Отметить окончание сегодня',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>cycles[0]?.end===localDay())).toBe(true);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Мой цикл'}).click();
 await expect(page.locator('.cycle-summary')).toContainText('1 дн.');
 expect(await page.evaluate(()=>cycles.length)).toBe(1);
});

test('cycle history edits recalculate averages and reject overlapping dates',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>saveCycles([{id:'a',start:'2024-01-01',end:'2024-01-05'},{id:'b',start:'2024-01-29',end:'2024-02-02'}]));
 await page.getByText('История (2)',{exact:true}).click();
 await page.locator('.cycle-history article').filter({hasText:'29.01.2024'}).getByRole('button',{name:'Редактировать'}).click();
 await page.locator('[name=start]').fill('2024-01-31');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.locator('.cycle-summary')).toContainText('30 дн.');
 await page.getByRole('button',{name:'+ Отметить',exact:true}).click();
 await page.locator('[name=start]').fill('2024-01-03');
 await page.locator('[name=end]').fill('2024-01-04');
 const dialog=page.waitForEvent('dialog');
 const click=page.getByRole('button',{name:'Сохранить',exact:true}).click();
 const d=await dialog;expect(d.message()).toContain('пересекается');await d.accept();await click;
 expect(await page.evaluate(()=>cycles.length)).toBe(2);
 await page.getByRole('button',{name:'Отмена',exact:true}).click();
 await page.getByText('История (2)',{exact:true}).click();
 page.once('dialog',d=>d.accept());
 await page.locator('.cycle-history article').filter({hasText:'31.01.2024'}).getByRole('button',{name:'Удалить'}).click();
 await expect(page.getByText('История (1)',{exact:true})).toBeVisible();
});
test('hidden cycle preserves history and suppresses neutral reminders',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 const date=n=>new Date(Date.parse(localDay())+n*86400000).toISOString().slice(0,10);
 await saveCycles([{id:'a',start:date(-56),end:date(-52)},{id:'b',start:date(-28),end:date(-24)}]);
 notificationPrefs=[{id:'cycle',name:'Личный календарь',enabled:true,days:2}];
 await BeautyStorage.set(notificationKey,notificationPrefs);go('home');
 });
 await expect(page.getByText('Личное напоминание',{exact:true})).toBeVisible();
 await page.evaluate(()=>go('settings-modules'));
 await page.locator('label.setting').filter({hasText:'Мой цикл'}).locator('input').uncheck();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await expect(page.locator('.tile').filter({hasText:'Мой цикл'})).toHaveCount(0);
 await expect(page.getByText('Личное напоминание',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>cycles.length)).toBe(2);
 await page.evaluate(()=>go('settings-modules'));
 await page.locator('label.setting').filter({hasText:'Мой цикл'}).locator('input').check();
 await page.evaluate(()=>go('home'));
 await expect(page.getByText('Личное напоминание',{exact:true})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Мой цикл'}).click();
 await expect(page.getByText('История (2)',{exact:true})).toBeVisible();
});

test('category management stays open and persists order visibility and reassignment',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-categories'));
 await page.locator('[name=newCategory]').fill('Тестовая категория');
 await page.locator('#screen').getByRole('button',{name:'Добавить',exact:true}).click();
 const row=page.locator('#screen .category-row').filter({has:page.locator('summary strong').getByText('Тестовая категория',{exact:true})});
 await expect(row).toBeVisible();
 const index=await page.evaluate(()=>categories.indexOf('Тестовая категория'));
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await row.getByRole('button',{name:'↑',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>categories.indexOf('Тестовая категория'))).toBe(index-1);
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await row.getByRole('button',{name:'Скрыть',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>categoryOptions().includes('Тестовая категория'))).toBe(false);
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await expect(row.getByRole('button',{name:'Показать',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>categories.indexOf('Тестовая категория'))).toBe(index-1);
 expect(await page.evaluate(()=>categoryOptions().includes('Тестовая категория'))).toBe(false);
 await page.evaluate(()=>go('settings-categories'));
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await row.getByRole('button',{name:'Показать',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>categoryOptions().includes('Тестовая категория'))).toBe(true);
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await expect(row.getByRole('button',{name:'Скрыть',exact:true})).toBeVisible();
 await page.evaluate(async()=>{
 await saveProducts([{id:'p',name:'Крем',category:'Тестовая категория',status:'Использую'}]);
 go('settings-categories');
 });
 if(!await row.evaluate(x=>x.open))await row.locator('summary').click();
 await row.locator('[name=target]').selectOption('Другое');
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Удалить категорию',exact:true}).click();
 await expect(row).toHaveCount(0);
 expect(await page.evaluate(()=>products[0].category)).toBe('Другое');
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>({category:products[0].category,exists:allCategories().includes('Тестовая категория')}))).toEqual({category:'Другое',exists:false});
});

test('reminder preferences persist and expiry reminders are ordered and actionable',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 const date=n=>new Date(Date.parse(localDay())+n*86400000).toISOString().slice(0,10);
 await saveProducts([{id:'a',name:'Позже',expiry:date(3),status:'Использую'},{id:'b',name:'Просроченный крем',expiry:date(-2),status:'Использую'},{id:'c',name:'Сегодня',expiry:date(0),status:'Использую'},{id:'d',name:'Далеко',expiry:date(8),status:'Использую'},{id:'e',name:'Пустой',expiry:date(-1),status:'Закончилось'}]);
 go('settings-notifications');
 });
 const row=page.locator('#screen form .reminder-setting').filter({hasText:'Срок годности средств'});
 await row.locator('input[type=checkbox]').check();
 await row.locator('[name=days]').fill('3');
 await page.getByRole('button',{name:'Сохранить настройки',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Настройки',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const reminders=page.locator('#screen .quick-action').filter({hasText:'срок годности'});
 await expect(reminders).toHaveCount(3);
 await expect(reminders.nth(0)).toContainText('Просроченный крем');
 await expect(reminders.nth(0)).toHaveClass(/reminder-overdue/);
 await expect(reminders.nth(1)).toContainText('Сегодня');
 await expect(reminders.nth(2)).toContainText('Позже');
 await reminders.nth(0).click();
 await expect(page.locator('[name=name]')).toHaveValue('Просроченный крем');
 await page.evaluate(()=>go('settings-notifications'));
 await expect(row.locator('[name=days]')).toHaveValue('3');
 await row.locator('input[type=checkbox]').uncheck();
 await page.getByRole('button',{name:'Сохранить настройки',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Настройки',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await expect(reminders).toHaveCount(0);
});

test('procedure reminders open completion and exact planned visit',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 const date=n=>new Date(Date.parse(localDay())+n*86400000).toISOString().slice(0,10);
 await saveProcedures([{id:'p',name:'Маникюр',type:'Салон',interval:14,reminder:true,history:[{id:'h',date:date(-15)}],appointments:[{id:'a',date:date(1),time:'12:30',master:'Анна',notes:'Следующий визит'},{id:'b',date:date(-1),time:'10:00'}]}]);
 notificationPrefs=[{id:'repeat',enabled:true,days:3},{id:'appointment',enabled:true,days:1}];
 await BeautyStorage.set(notificationKey,notificationPrefs);go('home');
 });
 const repeat=page.locator('#screen .quick-action').filter({hasText:'Маникюр · повторение'});
 const visit=page.locator('#screen .quick-action').filter({hasText:'Маникюр · посещение'});
 await expect(repeat).toHaveClass(/reminder-overdue/);
 await expect(visit).toHaveCount(1);
 await repeat.click();
 await expect(page.getByRole('heading',{name:'Отметить выполнение',exact:true})).toBeVisible();
 await page.evaluate(()=>go('home'));
 await visit.click();
 await expect(page.getByRole('heading',{name:'Редактировать посещение',exact:true})).toBeVisible();
 await expect(page.locator('[name=time]')).toHaveValue('12:30');
 await expect(page.locator('[name=master]')).toHaveValue('Анна');
 await expect(page.locator('[name=notes]')).toHaveValue('Следующий визит');
});
test('backup reminder respects interval and opens backup settings',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 notificationPrefs=[{id:'backup',enabled:true,days:7}];
 await BeautyStorage.set(notificationKey,notificationPrefs);
 lastBackup=localDay();go('home');
 });
 const reminder=page.locator('#screen .quick-action').filter({hasText:'Резервная копия'});
 await expect(reminder).toHaveCount(0);
 await page.evaluate(()=>{lastBackup=new Date(Date.parse(localDay())-7*86400000).toISOString().slice(0,10);go('home')});
 await expect(reminder).toBeVisible();
 await reminder.click();
 await expect(page.getByRole('heading',{name:'Хранилище и данные',exact:true})).toBeVisible();
});

test('backup interface rejects mismatched passwords and previews encrypted copy',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupPasswordRepeat]').fill('different-password');
 await page.getByRole('button',{name:'Скачать выбранные разделы'}).click();
 await expect(page.getByText('Пароли не совпадают',{exact:true})).toBeVisible();
 const bytes=await page.evaluate(async()=>Array.from(new Uint8Array(await (await BeautyBackup.create('test-password-123',[productKey])).arrayBuffer())));
 await page.locator('[name=backupFile]').setInputFiles({name:'test.bpbackup',mimeType:'application/json',buffer:Buffer.from(bytes)});
 await page.locator('[name=backupPassword]').fill('incorrect-password');
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await expect(page.getByText('Неверный пароль или повреждённая копия.',{exact:true})).toBeVisible();
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await expect(page.getByText('Выберите разделы для восстановления. Остальные данные останутся без изменений.',{exact:true})).toBeVisible();
 await expect(page.getByText(/Косметичка: 0 записей/)).toBeVisible();
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 await expect(page.getByText('Выберите разделы',{exact:true})).toBeVisible();
});

test('selective restore through interface preserves wishes and supports cancellation',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const bytes=await page.evaluate(async()=>{
 await BeautyStorage.set(productKey,[{id:'old',name:'Средство из копии'}]);
 const blob=await BeautyBackup.create('test-password-123',[productKey]);
 await BeautyStorage.batch([[productKey,[{id:'new',name:'Новое средство'}]],[wishKey,[{id:'w',name:'Повторная покупка',productId:'new'}]]]);
 return Array.from(new Uint8Array(await blob.arrayBuffer()));
 });
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupFile]').setInputFiles({name:'test.bpbackup',mimeType:'application/json',buffer:Buffer.from(bytes)});
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await page.getByRole('button',{name:'Восстановить выбранное'}).waitFor();
 await page.locator('#screen label.setting').filter({hasText:'Косметичка'}).last().locator('input').check();
 page.once('dialog',d=>d.dismiss());
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 expect(await page.evaluate(()=>products.map(p=>p.id))).toEqual(['new']);
 const dialogs=[];
 const accept=async d=>{dialogs.push(d.message());await d.accept()};
 page.on('dialog',accept);
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 page.off('dialog',accept);
 expect(dialogs.some(x=>x.includes('скорректировать связанные данные'))).toBeTruthy();
 expect(await page.evaluate(()=>products.map(p=>p.id))).toEqual(['old']);
 expect(await page.evaluate(()=>wishes.map(w=>[w.id,w.productId]))).toEqual([['w',null]]);
});

test('restore reconciles missing travel items and procedure references',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const bytes=await page.evaluate(async()=>{
 const blob=await BeautyBackup.create('test-password-123',[productKey,referenceKey]);
 await BeautyStorage.batch([[productKey,[{id:'p',name:'Крем'}]],[tripKey,[{id:'t',name:'Поездка',items:[{id:'p',checked:true}]}]],[referenceKey,[{id:'r',name:'Образ'}]],[procedureKey,[{id:'pr',name:'Макияж',type:'Дом',history:[{id:'h',date:localDay(),reference:'r',referenceName:'Образ'}],appointments:[]}]]]);
 return Array.from(new Uint8Array(await blob.arrayBuffer()));
 });
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupFile]').setInputFiles({name:'test.bpbackup',mimeType:'application/json',buffer:Buffer.from(bytes)});
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await page.getByRole('button',{name:'Восстановить выбранное'}).waitFor();
 for(const name of ['Косметичка','Вдохновение'])await page.locator('#screen label.setting').filter({hasText:name}).last().locator('input').check();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>trips.map(t=>[t.id,t.items.length]))).toEqual([['t',0]]);
 expect(await page.evaluate(()=>procedureList.map(p=>[p.id,p.history[0].reference,p.history[0].referenceName]))).toEqual([['pr','','Образ']]);
});
test('backup download produces readable encrypted file and records preparation date',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupPasswordRepeat]').fill('test-password-123');
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Скачать выбранные разделы'}).click();
 const download=await pending;
 expect(download.suggestedFilename()).toMatch(/\.bpbackup$/);
 await expect(page.getByText('Файл подготовлен. Проверьте сохранение.',{exact:true})).toBeVisible();
 const raw=require('node:fs').readFileSync(await download.path(),'utf8');
 const decoded=await page.evaluate(async raw=>BeautyBackup.read(new Blob([raw]),'test-password-123'),raw);
 expect(decoded.entries.some(x=>x[0]==='beauty-passport.products.v1')).toBeTruthy();
 expect(decoded.entries.some(x=>x[0]==='beauty-passport.cycle.v1')).toBeFalsy();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await expect(page.getByText(/Последняя подготовленная копия:/)).toBeVisible();
});

test('CSV export uses readable headers and flattened purchase history',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 await BeautyStorage.set(productKey,[{id:'internal-id',name:'Крем',brand:'Тест',photo:'data:image/png;base64,SECRET',notes:'=1+1',purchases:[{date:'2026-10-01',price:100},{date:'2026-11-01',price:200}]}]);
 });
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-data'));
 await expect(page.getByText('Строк для экспорта: 2',{exact:true})).toBeVisible();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Скачать CSV'}).click();
 const download=await pending;
 expect(download.suggestedFilename()).toContain('Косметичка');
 const raw=require('node:fs').readFileSync(await download.path(),'utf8');
 expect(raw.charCodeAt(0)).toBe(0xfeff);
 expect(raw).toContain('"Название";"Бренд"');
 expect(raw).toContain('2026-10-01');
 expect(raw).toContain('2026-11-01');
 expect(raw).toContain("'=1+1");
 expect(raw).not.toContain('internal-id');
 expect(raw).not.toContain('SECRET');
 expect(raw.split('\r\n')).toHaveLength(3);
});

test('CSV exports procedures, wishes, references, expenses and travel lists',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.batch([
 [productKey,[{id:'p',name:'Крем'}]],
 [procedureKey,[{id:'pr',name:'Маникюр',type:'Салон',history:[{id:'h',date:'2026-10-01',price:1200,reference:'r'}],appointments:[{id:'a',date:'2026-12-20',time:'12:00'}]}]],
 [referenceKey,[{id:'r',name:'Образ',collection:'Макияж',photo:'SECRET'}]],
 [wishKey,[{id:'w',name:'Помада',price:900,shopping:true,priority:'Высокий'}]],
 [expenseKey,[{id:'e',name:'Расход',date:'2026-10-02',price:300,category:'Другое'}]],
 [tripKey,[{id:'t',name:'Поездка',items:[{id:'p',checked:true}]}]]
 ]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-data'));
 for(const [section,expected] of [
 ['Процедуры',['Маникюр','Выполнено','Запланировано','Образ','12:00']],
 ['Хочу купить',['Помада','Высокий','900']],
 ['Вдохновение',['Образ','Макияж']],
 ['Расходы',['Расход','300','1200']],
 ['Списки для поездок',['Поездка','Крем','Да']]
 ]){
 await page.getByRole('button',{name:'Снять выбор',exact:true}).click();
 await page.locator('.settings-data-panel label').filter({hasText:section}).filter({hasNotText:/ · /}).locator('input').check();
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Скачать CSV'}).click();
 const download=await pending;
 const raw=require('node:fs').readFileSync(await download.path(),'utf8');
 for(const value of expected)expect(raw).toContain('"'+value+'"');
 expect(raw).not.toContain('SECRET');
 expect(raw).not.toContain('"id"');
 if(section==='Расходы')expect(raw).not.toContain('2026-12-20');
 }
});
test('cycle CSV requires explicit confirmation before download',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.set(cycleKey,[{id:'c',name:'Менструация',start:'2026-10-01',end:'2026-10-05'}]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-data'));
 await page.getByRole('button',{name:'Снять выбор',exact:true}).click();
 await page.locator('.settings-data-panel label').filter({hasText:'Мой цикл'}).filter({hasNotText:/ · /}).locator('input').check();
 let downloads=0;
 page.on('download',()=>downloads++);
 page.once('dialog',d=>d.dismiss());
 await page.getByRole('button',{name:'Скачать CSV'}).click();
 expect(downloads).toBe(0);
 page.once('dialog',d=>d.accept());
 const pending=page.waitForEvent('download');
 await page.getByRole('button',{name:'Скачать CSV'}).click();
 const download=await pending;
 const raw=require('node:fs').readFileSync(await download.path(),'utf8');
 expect(raw).toContain('"Начало";"Окончание"');
 expect(raw).toContain('"2026-10-01";"2026-10-05"');
});

test('selective deletion preserves linked wishes, trips and expense history',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.batch([
 [productKey,[{id:'p',name:'Тестовый крем',price:500,purchase:'2026-10-01'}]],
 [wishKey,[{id:'w',name:'Тестовое желание',productId:'p'}]],
 [tripKey,[{id:'t',name:'Тестовая поездка',items:[{id:'p',checked:true}]}]]
 ]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-data'));
 await page.getByRole('checkbox',{name:'Косметичка · 1',exact:true}).check();
 const remove=page.getByRole('button',{name:'Удалить выбранные данные'});
 page.once('dialog',d=>d.dismiss());
 await remove.click();
 expect(await page.evaluate(async()=>(await BeautyStorage.get(productKey)).length)).toBe(1);
 const cancelPrompt=async d=>{if(d.type()==='confirm')await d.accept();else await d.accept('НЕВЕРНО')};
 page.on('dialog',cancelPrompt);
 await remove.click();
 page.off('dialog',cancelPrompt);
 expect(await page.evaluate(async()=>(await BeautyStorage.get(productKey)).length)).toBe(1);
 const confirmDelete=async d=>{if(d.type()==='confirm')await d.accept();else await d.accept('УДАЛИТЬ')};
 page.on('dialog',confirmDelete);
 await Promise.all([page.waitForEvent('load'),remove.click()]);
 page.off('dialog',confirmDelete);
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>({products:await BeautyStorage.get(productKey),wishes:await BeautyStorage.get(wishKey),trips:await BeautyStorage.get(tripKey),expenses:expenseRows()}));
 expect(result.products).toEqual([]);
 expect(result.wishes[0].productId).toBeNull();
 expect(result.trips[0].items).toEqual([]);
 expect(result.expenses.some(x=>x.name==='Тестовый крем'&&x.price===500)).toBe(true);
});

test('deleting expenses, references and cycle preserves live procedure costs',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.batch([
 [procedureKey,[{id:'p',name:'Тестовая процедура',type:'Салон',history:[{id:'h',date:'2026-10-01',price:1200,reference:'r'}],appointments:[]}]],
 [referenceKey,[{id:'r',name:'Тестовый образ',collection:'Общее'}]],
 [expenseKey,[{id:'e',name:'Ручной расход',date:'2026-10-01',price:300}]],
 [cycleKey,[{id:'c',name:'Менструация',start:'2026-10-01',end:'2026-10-05'}]]
 ]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-data'));
 for(const name of ['Расходы · 1','Вдохновение · 1','Мой цикл · 1'])await page.getByRole('checkbox',{name,exact:true}).check();
 const handler=async d=>{if(d.type()==='confirm')await d.accept();else await d.accept('УДАЛИТЬ')};
 page.on('dialog',handler);
 await Promise.all([page.waitForEvent('load'),page.getByRole('button',{name:'Удалить выбранные данные'}).click()]);
 page.off('dialog',handler);
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>({refs:await BeautyStorage.get(referenceKey),cycles:await BeautyStorage.get(cycleKey),manual:await BeautyStorage.get(expenseKey),procedures:await BeautyStorage.get(procedureKey),expenses:expenseRows()}));
 expect(result.refs).toEqual([]);
 expect(result.cycles).toEqual([]);
 expect(result.manual).toEqual([]);
 expect(result.procedures[0].history[0].reference).toBe('');
 expect(result.procedures[0].history[0].referenceName).toBe('Тестовый образ');
 expect(result.expenses.map(x=>x.price)).toEqual([1200]);
});

test('wishlist purchase transfers actual price into cosmetics and expenses exactly once',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.set(wishKey,[{id:'w',name:'Тестовая помада',price:900,shopping:true,priority:'Высокий',category:'Макияж'}]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('wishlist');purchaseWish(wishes[0])});
 await page.locator('[name=price]').fill('750');
 await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products.length)).toBe(1);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(()=>({products,wishes,expenses:expenseRows()}));
 expect(result.products[0].name).toBe('Тестовая помада');
 expect(result.products[0].price).toBe(750);
 expect(result.wishes[0].archived).toBe(true);
 expect(result.wishes[0].shopping).toBe(false);
 expect(result.expenses.map(x=>x.price)).toEqual([750]);
});

test('reference to planned visit, calendar, completion and actual expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Вдохновение'}).click();
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Референс маникюра');
 await page.locator('[name=link]').fill('https://example.com/manicure');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('button',{name:'Открыть Референс маникюра'})).toBeVisible();
 const ref=await page.evaluate(()=>references[0].id);
 const today=await page.evaluate(()=>localDay());
 await page.evaluate(()=>go('procedures'));
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Тестовый маникюр');
 await page.locator('[name=type]').selectOption('Салон');
 await page.locator('[name=reference]').selectOption(ref);
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 const card=page.locator('.procedure-card').filter({hasText:'Тестовый маникюр'});
 await expect(card).toBeVisible();
 await card.getByRole('button',{name:'Запланировать',exact:true}).click();
 await page.locator('[name=date]').fill(today);
 await page.locator('[name=time]').fill('12:30');
 await expect(page.locator('[name=reference]')).toHaveValue(ref);
 await page.getByRole('button',{name:'Изменить референс',exact:true}).click();
 await expect(page.locator('.visit-reference-tile').filter({hasText:'Референс маникюра'})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Готово',exact:true}).click();
 await expect(page.locator('[name=reference]')).toHaveValue(ref);
 await page.getByRole('button',{name:'Запланировать',exact:true}).click();
 await expect(card.getByText('Запланированные посещения (1)')).toBeVisible();
 expect(await page.evaluate(()=>expenseRows())).toEqual([]);
 await page.locator('#nav').getByRole('button',{name:'Календарь',exact:true}).click();
 await page.getByRole('button',{name:today,exact:true}).click();
 await expect(page.locator('.calendar-event').filter({hasText:'Тестовый маникюр'})).toContainText('12:30');
 await page.locator('.calendar-event').filter({hasText:'Тестовый маникюр'}).click();
 await expect(page.locator('.visit-detail')).toContainText('12:30');
 await expect(page.locator('.visit-detail-reference')).toContainText('Референс маникюра');
 await page.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Отметить выполнение',exact:true})).toBeVisible();
 await expect(page.locator('[name=reference]')).toHaveValue(ref);
 await page.locator('[name=price]').fill('1500');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(card.getByText('История (1)')).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(()=>({p:procedureList[0],expenses:expenseRows()}));
 expect(result.p.appointments).toEqual([]);
 expect(result.p.history).toHaveLength(1);
 expect(result.p.history[0].reference).toBe(ref);
 expect(result.expenses.map(x=>[x.name,x.price])).toEqual([['Тестовый маникюр',1500]]);
 await page.locator('#nav').getByRole('button',{name:'Календарь',exact:true}).click();
 await expect(page.locator('.calendar-event').filter({hasText:'Тестовый маникюр'})).toHaveCount(0);
});

test('repurchase prevents duplicate wishes and preserves expiry history after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>saveProducts([{id:'p48',name:'Крем повторной покупки',category:'Уход за лицом',purchase:'2026-10-01',price:1000,expiry:'2027-01-01',status:'Закончилось'}]));
 await page.evaluate(()=>repurchase(products[0]));
 await expect.poll(()=>page.evaluate(()=>wishes.length)).toBe(1);
 await page.evaluate(()=>repurchase(products[0]));
 expect(await page.evaluate(()=>wishes.length)).toBe(1);
 await page.evaluate(()=>{go('wishlist');purchaseWish(wishes[0])});
 await page.locator('[name=date]').fill('2026-11-01');
 await page.locator('[name=price]').fill('1400');
 await page.locator('[name=expiry]').fill('2027-06-01');
 await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].purchases?.length)).toBe(2);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(()=>({products,wishes,expenses:expenseRows()}));
 expect(result.products).toHaveLength(1);
 expect(result.products[0]).toMatchObject({id:'p48',purchase:'2026-11-01',price:1400,expiry:'2027-06-01',status:'В запасе'});
 expect(result.products[0].purchases.map(x=>[x.date,x.price,x.expiry])).toEqual([['2026-10-01',1000,'2027-01-01'],['2026-11-01',1400,'2027-06-01']]);
 expect(result.wishes).toHaveLength(1);
 expect(result.wishes[0]).toMatchObject({productId:'p48',archived:true,shopping:false});
 expect(result.expenses.map(x=>x.price).sort((a,b)=>a-b)).toEqual([1000,1400]);
});

test('general calendar combines expiry and appointments and filters selected dates',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>BeautyStorage.batch([
 [productKey,[{id:'cal-p',name:'Календарный крем',expiry:'2026-12-10',status:'Использую'}]],
 [procedureKey,[{id:'cal-pr',name:'Календарный маникюр',type:'Салон',history:[],appointments:[{id:'cal-a',date:'2026-12-12',time:'12:30'}]}]]
 ]));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('#nav').getByRole('button',{name:'Календарь',exact:true}).click();
 await page.locator('[name=month]').fill('2026-12');
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный крем'})).toBeVisible();
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный маникюр'})).toBeVisible();
 await page.getByRole('button',{name:'2026-12-10',exact:true}).click();
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный крем'})).toBeVisible();
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный маникюр'})).toHaveCount(0);
 await page.getByRole('button',{name:'2026-12-12',exact:true}).click();
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный маникюр'})).toContainText('12:30');
 await expect(page.locator('.calendar-event').filter({hasText:'Календарный крем'})).toHaveCount(0);
});

test('hidden cosmetics disappear from calendar but retain expenses and return after enabling',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'hidden-p',name:'Скрываемый крем',status:'Использую',expiry:'2026-12-10',purchase:'2026-12-01',price:450}]);go('settings-modules')});
 await page.getByLabel('Косметичка',{exact:true}).uncheck();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('#nav').getByRole('button',{name:'Календарь',exact:true}).click();
 await page.locator('[name=month]').fill('2026-12');
 await expect(page.locator('.calendar-event').filter({hasText:'Скрываемый крем'})).toHaveCount(0);
 expect(await page.evaluate(()=>expenseRows().map(x=>x.price))).toEqual([450]);
 await page.evaluate(()=>go('settings-modules'));
 await page.getByLabel('Косметичка',{exact:true}).check();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('#nav').getByRole('button',{name:'Календарь',exact:true}).click();
 await page.locator('[name=month]').fill('2026-12');
 await expect(page.locator('.calendar-event').filter({hasText:'Скрываемый крем'})).toBeVisible();
 expect(await page.evaluate(()=>products.length)).toBe(1);
 expect(await page.evaluate(()=>expenseRows().map(x=>x.price))).toEqual([450]);
});

test('full encrypted backup restores all seven modules and linked records',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
 const entries=[[productKey,[{id:'p',name:'Крем',price:450,purchase:'2026-12-01'}]],[tripKey,[{id:'t',name:'Поездка',items:[{id:'p',checked:true}]}]],[wishKey,[{id:'w',name:'Крем',productId:'p'}]],[referenceKey,[{id:'r',name:'Образ',link:'https://example.com'}]],[procedureKey,[{id:'pr',name:'Маникюр',type:'Салон',history:[{id:'h',date:'2026-12-01',price:900,reference:'r',referenceName:'Образ'}],appointments:[]} ]],[expenseKey,[{id:'e',name:'Расход',date:'2026-12-01',price:150}]],[cycleKey,[{id:'c',name:'Менструация',start:'2026-11-01',end:'2026-11-05'}]],[notificationKey,[{id:'expiry',name:'Срок годности',enabled:true,days:7}]]];
 await BeautyStorage.batch(entries);
 localStorage.setItem('beauty-passport.settings.v1',JSON.stringify(['cycle']));
 const blob=await BeautyBackup.create('test-password-123');
 await BeautyStorage.batch(entries.map(([k])=>[k,[]]));
 localStorage.removeItem('beauty-passport.settings.v1');
 return {entries,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))};
 });
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupFile]').setInputFiles({name:'full.bpbackup',mimeType:'application/json',buffer:Buffer.from(fixture.bytes)});
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await page.getByRole('button',{name:'Восстановить выбранное'}).waitFor();
 for(const [name] of await page.evaluate(()=>BeautyBackup.groups))await page.locator('#screen label.setting').filter({hasText:name}).last().locator('input').check();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const restored=await page.evaluate(async keys=>Promise.all(keys.map(async k=>[k,await BeautyStorage.get(k)])),fixture.entries.map(([k])=>k));
 expect(restored).toEqual(fixture.entries);
 expect(await page.evaluate(()=>expenseRows().map(x=>x.price).sort((a,b)=>a-b))).toEqual([150,450,900]);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('beauty-passport.settings.v1')))).toEqual(['cycle']);
});

test('third purchase after archived wish preserves cumulative expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>saveProducts([{id:'p49',name:'Крем',category:'Уход за лицом',purchase:'2026-09-01',price:1000,status:'Закончилось'}]));
 for(const [i,date,price] of [[1,'2026-10-01',1200],[2,'2026-11-01',1500]]){
 await page.evaluate(()=>repurchase(products[0]));
 await expect.poll(()=>page.evaluate(()=>wishes.filter(w=>!w.archived).length)).toBe(1);
 await page.evaluate(()=>{go('wishlist');purchaseWish(wishes.find(w=>!w.archived))});
 await page.locator('[name=date]').fill(date);
 await page.locator('[name=price]').fill(String(price));
 await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].purchases?.length)).toBe(i+1);
 expect(await page.evaluate(()=>wishes.filter(w=>!w.archived).length)).toBe(0);
 }
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(()=>({products,wishes,expenses:expenseRows()}));
 expect(result.products).toHaveLength(1);
 expect(result.products[0].id).toBe('p49');
 expect(result.products[0].purchases.map(x=>x.price)).toEqual([1000,1200,1500]);
 expect(result.wishes).toHaveLength(2);
 expect(new Set(result.wishes.map(w=>w.id)).size).toBe(2);
 expect(result.wishes.every(w=>w.archived&&!w.shopping&&w.productId==='p49')).toBe(true);
 expect(result.expenses).toHaveLength(3);
 expect(result.expenses.reduce((s,x)=>s+x.price,0)).toBe(3700);
});

test('correcting latest repurchase price preserves earlier expenses after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{
 await saveProducts([{id:'p50',name:'Крем',category:'Уход за лицом',purchase:'2026-11-01',price:1500,expiry:'2027-06-01',status:'В запасе',purchases:[{id:'first50',date:'2026-10-01',price:1000,expiry:'2027-01-01'},{id:'last50',date:'2026-11-01',price:1500,expiry:'2027-06-01'}]}]);
 go('cosmetics');editProduct(products[0]);
 });
 await expect(page.getByRole('heading',{name:'Редактировать средство'})).toBeVisible();
 await page.locator('[name=price]').fill('1300');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>products[0].price)).toBe(1300);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(()=>({products,expenses:expenseRows()}));
 expect(result.products).toHaveLength(1);
 expect(result.products[0].price).toBe(1300);
 expect(result.products[0].purchases).toEqual([{id:'first50',date:'2026-10-01',price:1000,expiry:'2027-01-01'},{id:'last50',date:'2026-11-01',price:1300,expiry:'2027-06-01',includeExpense:true}]);
 expect(result.expenses).toHaveLength(2);
 expect(result.expenses.reduce((s,x)=>s+x.price,0)).toBe(2300);
 await page.evaluate(()=>go('expenses'));
 await page.getByRole('button',{name:'Всё время',exact:true}).click();
 await expect(page.locator('.expense-hero')).toContainText('2 записей');
});

test('home shows three upcoming visits ordered by date and time',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProcedures([{id:'home-p',name:'Маникюр',type:'Салон',history:[],appointments:[{id:'a',date:'2099-01-03',time:'10:00'},{id:'b',date:'2099-01-01',time:'13:00'},{id:'c',date:'2099-01-01',time:'09:00'},{id:'d',date:'2099-01-04',time:'10:00'}]}]);go('home')});
 await expect(page.locator('.upcoming-visit')).toHaveCount(3);
 await expect(page.locator('.upcoming-visit').first()).toContainText('09:00');
 await expect(page.locator('.upcoming-visit').first().locator('.upcoming-date strong')).toHaveText('01');
 await expect(page.locator('.upcoming-visit').first().locator('.upcoming-date small')).toHaveText('января');
 await page.locator('.upcoming-visit').first().click();
 await expect(page.locator('.visit-detail')).toContainText('01.01.2099 09:00');
 await page.getByRole('button',{name:'Редактировать запись',exact:true}).click();
 await expect(page.locator('[name=date]')).toHaveValue('2099-01-01');
 await expect(page.locator('[name=time]')).toHaveValue('09:00');
});
test('calendar selected date prefills planned visit',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProcedures([{id:'cal-p',name:'Маникюр',type:'Салон',history:[],appointments:[]}]);go('calendar')});
 await page.locator('[name=month]').fill('2099-01');
 await page.getByRole('button',{name:'2099-01-15',exact:true}).click();
 await page.getByRole('button',{name:'+ Записаться к мастеру',exact:true}).click();
 await page.getByRole('button',{name:'Маникюр · Салон',exact:true}).click();
 await expect(page.locator('[name=date]')).toHaveValue('2099-01-15');
 await page.locator('[name=time]').fill('13:30');
 await page.getByRole('button',{name:'Запланировать',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>procedureList[0].appointments[0]?.date)).toBe('2099-01-15');
 expect(await page.evaluate(()=>expenseRows().length)).toBe(0);
});
test('form back confirms unsaved edits and returns to parent',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.locator('.tile').filter({hasText:'Косметичка'}).click();
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('Несохранённое средство');
 page.once('dialog',d=>d.dismiss());
 await page.getByRole('button',{name:'← Назад',exact:true}).click();
 await expect(page.locator('[name=name]')).toHaveValue('Несохранённое средство');
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'← Назад',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Косметичка',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>products.length)).toBe(0);
});

test('saved product links use safe external targets',async({page})=>{await page.goto('http://127.0.0.1:8080');await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();await page.evaluate(async()=>{await saveProducts([{id:'p',name:'Крем',status:'Использую',link:'https://example.com/product'},{id:'bad',name:'Другой',status:'Использую',link:'javascript:alert(1)'}]);go('cosmetics')});const link=page.locator('.product-link');await expect(link).toHaveCount(1);await expect(link).toHaveAttribute('href','https://example.com/product');await expect(link).toHaveAttribute('target','_blank');await expect(link).toHaveAttribute('rel','noopener noreferrer')});

test('category drag persists reordered categories',async({page})=>{await page.goto('http://127.0.0.1:8080');await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();await page.evaluate(()=>go('settings-categories'));const rows=page.locator('.category-row');const first=await rows.nth(0).locator('strong').textContent();const grip=await rows.nth(0).locator('.category-grip').boundingBox();const target=await rows.nth(1).boundingBox();await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);await page.mouse.down();await page.mouse.move(target.x+20,target.y+target.height/2,{steps:8});await page.mouse.up();await expect(rows.nth(1).locator('strong')).toHaveText(first);await page.reload();await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();expect(await page.evaluate(()=>allCategories()[1])).toBe(first)});

test('card actions stay aligned across mobile widths and menus do not resize cards',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{await saveProducts([{id:'a',name:'Тени',status:'Использую',rating:'5',link:'https://example.com',created:2},{id:'b',name:'Крем',status:'В запасе',created:1}]);go('cosmetics')});
 await page.getByRole('button',{name:'Каталог',exact:true}).click();
 for(const width of [320,375,390,430]){
  await page.setViewportSize({width,height:844});
  const cards=page.locator('.cosmetic-card');
  const before=await cards.first().boundingBox();
  await cards.first().locator('.product-menu summary').click();
  const after=await cards.first().boundingBox();
  expect(Math.abs(after.height-before.height)).toBeLessThan(2);
  await cards.nth(1).locator('.product-menu summary').click();
  await expect(page.locator('.product-menu[open]')).toHaveCount(1);
  await page.getByRole('heading',{name:'Косметичка',exact:true}).click();
  expect(await page.evaluate(()=>document.body.scrollWidth<=document.body.clientWidth+1)).toBeTruthy();
 }
});

test('home care schedule and one click completion persist without expenses',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{procedureType='Дом';go('procedures')});
 await page.getByRole('button',{name:'+ Добавить',exact:true}).click();
 await page.locator('[name=name]').fill('LED-маска');
 await page.locator('[name=schedule]').selectOption('interval');
 await page.locator('[name=interval]').fill('2');
 await page.locator('[name=duration]').fill('15');
 await page.locator('[name=period]').selectOption('Вечер');
 await page.locator('[name=notes]').fill('Инструкция');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.getByRole('button',{name:'Выполнено сегодня',exact:true}).click();
 await expect(page.getByRole('button',{name:'Сегодня выполнено',exact:true})).toBeDisabled();
 expect(await page.evaluate(()=>({count:procedureList[0].history.length,expenses:expenseRows().length,next:procedureDates(procedureList[0]).next,expected:new Date(Date.parse(localDay())+2*86400000).toISOString().slice(0,10)}))).toEqual(expect.objectContaining({count:1,expenses:0,next:await page.evaluate(()=>new Date(Date.parse(localDay())+2*86400000).toISOString().slice(0,10))}));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>({schedule:procedureList[0].homeSchedule,duration:procedureList[0].homeDuration,period:procedureList[0].homePeriod,count:procedureList[0].history.length}))).toEqual({schedule:'interval',duration:15,period:'Вечер',count:1});
});
test('home care date calculation supports daily weekdays and manual schedules',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>{const p={type:'Дом',history:[{date:'2026-12-07'}]};return [procedureDates({...p,homeSchedule:'daily'}).next,procedureDates({...p,homeSchedule:'weekdays',homeDays:[3,5]}).next,procedureDates({...p,homeSchedule:'manual'}).next]})).toEqual(['2026-12-08','2026-12-09',null]);
});

test('fitness activity persists and appears in calendar',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-activity');fitnessActivityEdit({training:true,status:'planned'})});
 await page.locator('[name=name]').fill('Пилатес');
 await page.locator('[name=duration]').fill('45');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Пилатес',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('calendar'));
 await expect(page.getByRole('button',{name:/Пилатес/})).toBeVisible();
 expect(await page.evaluate(()=>fitnessWeek().length)).toBe(0);
});
test('fitness measurement persists after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-measurements');fitnessMeasurementEdit()});
 await page.locator('[name=weight]').fill('58.5');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByText('Вес · 58.5 кг',{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>fitnessData.measurements[0].values.weight)).toBe(58.5);
});
test('fitness membership expense is counted once and encrypted backup round trips',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-expenses');fitnessSubscriptionEdit()});
 await page.locator('[name=name]').fill('Бассейн');
 await page.locator('[name=price]').fill('3000');
 await page.locator('[name=remaining]').fill('8');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Абонементы',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>expenseRows().filter(x=>x.source==='Фитнес').reduce((n,x)=>n+x.price,0))).toBe(3000);
 expect(await page.evaluate(async()=>{const blob=await BeautyBackup.create('test-password',[fitnessKey]);const p=await BeautyBackup.read(blob,'test-password');return p.entries[0][1]})).toEqual(await page.evaluate(()=>fitnessData));
});

test('fitness workout PDF program editing and quick completion',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-workouts');fitnessEdit('workouts')});
 await page.locator('[name=name]').fill('Силовая');
 await page.locator('[name=pdf]').setInputFiles({name:'workout.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
 await page.getByRole('button',{name:'+ Упражнение',exact:true}).click();
 await page.locator('[name=exercise]').fill('Приседания');
 await page.locator('[name=sets]').fill('3');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Силовая',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Выполнено сегодня',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>fitnessData.activity.length)).toBe(1);
 await page.evaluate(()=>{go('fitness-programs');fitnessEdit('programs')});
 await page.locator('[name=name]').fill('Моя программа');
 await page.getByRole('button',{name:'+ Тренировка',exact:true}).click();
 await page.locator('[name=day]').selectOption('Понедельник');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Моя программа',exact:true})).toBeVisible();
 await page.evaluate(()=>fitnessEdit('programs',fitnessData.programs[0]));
 await page.locator('[name=name]').fill('Новая программа');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Новая программа',exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>({pdf:fitnessData.workouts[0].pdf.startsWith('data:application/pdf'),exercise:fitnessData.workouts[0].exercises[0].name,linked:fitnessData.programs[0].entries[0].workoutId===fitnessData.workouts[0].id,done:fitnessData.activity[0].status}))).toEqual({pdf:true,exercise:'Приседания',linked:true,done:'done'});
 expect(await page.evaluate(async()=>{const p=await BeautyBackup.read(await BeautyBackup.create('test-password',[fitnessKey]),'test-password');return p.entries[0][1].workouts[0].pdf===fitnessData.workouts[0].pdf})).toBe(true);
});
test('fitness photo diary uploads compares and backs up two photos',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 for(const date of ['2026-11-01','2026-12-01']){
 await page.evaluate(()=>{go('fitness-photos');fitnessPhotoEdit()});
 await page.locator('[name=date]').fill(date);
 await page.locator('[name=photo]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:png});
 await page.locator('[name=angle]').selectOption('Анфас');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Фотодневник',exact:true})).toBeVisible();
 }
 await page.getByRole('button',{name:'Сравнить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Сравнение фотографий'})).toBeVisible();
 await expect(page.locator('#screen img')).toHaveCount(2);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(async()=>{const p=await BeautyBackup.read(await BeautyBackup.create('test-password',[fitnessKey]),'test-password');return p.entries[0][1].photos})).toEqual(await page.evaluate(()=>fitnessData.photos));
 expect(await page.evaluate(()=>fitnessData.photos.length)).toBe(2);
});

test('fitness search reminders and hidden module',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(async()=>{fitnessData={...emptyFitness(),activity:[{id:'a',name:'Пилатес тест',date:localDay(),status:'planned',training:true,exercises:[]}]};await BeautyStorage.set(fitnessKey,fitnessData);notificationPrefs=[{id:'fitnessTraining',name:'Фитнес',enabled:true,days:1}];go('home')});
 await expect(page.getByText('Пилатес тест · тренировка',{exact:true})).toBeVisible();
 await page.evaluate(()=>go('search'));
 await page.locator('[name=q]').fill('Пилатес тест');
 await expect(page.getByText('Пилатес тест',{exact:true})).toBeVisible();
 await page.evaluate(()=>{hidden=[...hidden,'fitness'];go('search')});
 await expect(page.getByText('Пилатес тест',{exact:true})).toHaveCount(0);
 await page.evaluate(()=>go('home'));
 await expect(page.getByText('Пилатес тест · тренировка',{exact:true})).toHaveCount(0);
});
test('fitness membership renewal preserves previous expense and session deduction',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-expenses');fitnessSubscriptionEdit()});
 await page.locator('[name=name]').fill('Бассейн');
 await page.locator('[name=price]').fill('3000');
 await page.locator('[name=remaining]').fill('8');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.getByRole('button',{name:'Списать занятие',exact:true}).click();
 await expect(page.getByText('Осталось занятий: 7',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Продлить',exact:true}).click();
 await page.locator('[name=price]').fill('3500');
 await page.locator('[name=remaining]').fill('10');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByText('Осталось занятий: 10',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>({subscriptions:fitnessData.subscriptions.length,expenses:fitnessData.expenses.length,total:expenseRows().filter(x=>x.source==='Фитнес').reduce((n,x)=>n+x.price,0)}))).toEqual({subscriptions:1,expenses:2,total:6500});
});

test('fitness encrypted backup restores linked records after local deletion',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const result=await page.evaluate(async()=>{
 const date=localDay(),original={...emptyFitness(),workouts:[{id:'w',name:'Пилатес',exercises:[]}],programs:[{id:'p',name:'Программа',entries:[{workoutId:'w',day:'Понедельник'}],scheduleEnabled:true,scheduleStart:date}],activity:[{id:'a',name:'Пилатес',workoutId:'w',date,status:'cancelled',training:false,exercises:[]}],measurements:[{id:'m',date,values:{weight:58}}],photos:[{id:'f',date,measurementId:'m',photo:'data:image/png;base64,AA=='}]};
 await BeautyStorage.set(fitnessKey,original);
 const blob=await BeautyBackup.create('test-password',[fitnessKey]);
 await BeautyStorage.set(fitnessKey,emptyFitness());
 const cleared=(await BeautyStorage.get(fitnessKey)).workouts.length===0;
 const restored=await BeautyBackup.read(blob,'test-password');
 await BeautyStorage.batch(restored.entries);
 return {cleared,equal:JSON.stringify(await BeautyStorage.get(fitnessKey))===JSON.stringify(original)};
 });
 expect(result).toEqual({cleared:true,equal:true});
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>fitnessData.programs[0].entries[0].workoutId===fitnessData.workouts[0].id&&fitnessData.photos[0].measurementId===fitnessData.measurements[0].id&&fitnessData.activity[0].status==='cancelled')).toBe(true);
});

test('fitness recurring occurrence can be moved and cancelled',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const original=await page.evaluate(()=>{fitnessData={...emptyFitness(),workouts:[{id:'w',name:'Пилатес',exercises:[]}],programs:[{id:'p',name:'Программа',scheduleEnabled:true,scheduleStart:'2026-12-01',entries:[{workoutId:'w',day:'Понедельник'}]}]};go('fitness-activity');const a=fitnessRecurring('2026-12')[0];fitnessActivityEdit(a);return a.occurrence});
 await page.locator('[name=date]').fill('2026-12-08');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Активность',exact:true})).toBeVisible();
 expect(await page.evaluate(o=>!fitnessRecurring('2026-12').some(a=>a.occurrence===o),original)).toBe(true);
 await page.getByRole('button',{name:'Редактировать',exact:true}).click();
 await page.locator('[name=status]').selectOption('Отменено');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByText(/Отменено/)).toBeVisible();
 expect(await page.evaluate(o=>fitnessData.activity[0].status==='cancelled'&&!fitnessRecurring('2026-12').some(a=>a.occurrence===o),original)).toBe(true);
});
test('fitness steps distance rest and comparison on mobile',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{go('fitness-activity');fitnessActivityEdit()});
 await page.locator('[name=name]').fill('Прогулка');
 await page.locator('[name=steps]').fill('8000');
 await page.locator('[name=distance]').fill('5.5');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByText(/8000 шагов/)).toBeVisible();
 await page.evaluate(()=>fitnessActivityEdit());
 await page.locator('[name=status]').selectOption('День отдыха');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.getByRole('heading',{name:'День отдыха',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>fitnessData.activity.some(a=>a.steps===8000&&a.distance===5.5)&&fitnessData.activity.some(a=>a.status==='rest'&&!a.training))).toBe(true);
 await page.evaluate(()=>{fitnessData.measurements=[{id:'m1',date:'2026-11-01',values:{weight:58}},{id:'m2',date:'2026-11-10',values:{weight:57}},{id:'m3',date:'2026-12-01',values:{weight:59}}];go('fitness-measurements');fitnessMeasurementCompare()});
 await page.locator('[name=secondMeasurement]').selectOption('m2');
 await expect(page.locator('.fitness-compare-table')).toContainText('-1');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('fitness selective backup import through interface',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 const bytes=await page.evaluate(async()=>{await BeautyStorage.set(fitnessKey,{...emptyFitness(),workouts:[{id:'w',name:'Восстановленная тренировка',exercises:[]}]});const blob=await BeautyBackup.create('test-password-123',[fitnessKey]);await BeautyStorage.set(fitnessKey,emptyFitness());await BeautyStorage.set(productKey,[{id:'p',name:'Крем'}]);return Array.from(new Uint8Array(await blob.arrayBuffer()))});
 await page.reload();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>go('settings-backup'));
 await page.locator('[name=backupPassword]').fill('test-password-123');
 await page.locator('[name=backupFile]').setInputFiles({name:'fitness.bpbackup',mimeType:'application/json',buffer:Buffer.from(bytes)});
 await page.getByRole('button',{name:'Открыть копию'}).click();
 await page.getByRole('button',{name:'Восстановить выбранное'}).waitFor();
 await page.locator('#screen label.setting').filter({hasText:'Фитнес'}).last().locator('input').check();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Восстановить выбранное'}).click();
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 expect(await page.evaluate(()=>[fitnessData.workouts[0].name,products[0].name])).toEqual(['Восстановленная тренировка','Крем']);
});
test('fitness mobile sections and recurring calendar reminders',async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.goto('http://127.0.0.1:8080');
 await expect(page.getByRole('heading',{name:'Мои разделы'})).toBeVisible();
 await page.evaluate(()=>{const today=localDay(),day=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'][new Date(today+'T00:00:00Z').getUTCDay()];fitnessData={...emptyFitness(),workouts:[{id:'w',name:'Повторяемый пилатес',exercises:[]}],programs:[{id:'p',name:'Программа',scheduleEnabled:true,scheduleStart:today,entries:[{workoutId:'w',day}]}]};notificationPrefs=[{id:'fitnessTraining',name:'Фитнес',enabled:true,days:1}];go('home')});
 await expect(page.getByText('Повторяемый пилатес · тренировка',{exact:true})).toBeVisible();
 await page.evaluate(()=>go('calendar'));
 await expect(page.locator('.calendar-event').filter({hasText:'Повторяемый пилатес'}).first()).toBeVisible();
 for(const section of ['fitness','fitness-workouts','fitness-programs','fitness-activity','fitness-measurements','fitness-photos','fitness-expenses']){
 await page.evaluate(id=>go(id),section);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),section).toBe(true);
 }
});

const SUPABASE_URL="https://qgnnzybeafqcsaqronpl.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_tVpz1JO5ix1EHu1kFqm9Bw_algtXmsu";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let sessionUser=null,activeBusiness=null,activeRole="staff",currentPage="overview",activeForm="",authMode="signin",teamMembers=[],recoverySession=null;
let inventoryChannel=null,inventoryRefreshTimer=null,inventoryRefreshInterval=null;
let saleCart=[];
let data={products:[],sales:[],saleItems:[],customers:[],expenses:[],suppliers:[],purchases:[],customerPayments:[],attendance:[],qrTables:[],qrOrders:[],qrAssets:[],bookings:[],storeOrders:[]};
const qrToken=new URLSearchParams(window.location.search).get("qr");
const qrAssetToken=new URLSearchParams(window.location.search).get("qra");
const publicStoreSlug=new URLSearchParams(window.location.search).get("store");
let publicStoreData=null,publicStoreCart={},publicStoreRequestToken=null;
let guestMenu=[],guestCart={},guestBusinessName="",guestTableName="",guestCustomerName="",guestOrderNotes="";
const $=id=>document.getElementById(id);
const money=n=>"RWF "+Number(n||0).toLocaleString("en-US");
const total=a=>a.reduce((s,x)=>s+Number(x.amount||0),0);
const dateText=v=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}):"—";
function printReceipt(saleId){
 const sale=data.sales.find(s=>s.id===saleId);if(!sale)return;
 const customer=data.customers.find(x=>x.id===sale.customerId);
 const w=window.open("","_blank","width=420,height=700");
 if(!w){toast("Please allow pop-ups to print receipts.");return;}
 const html='<!doctype html><html><head><meta charset="utf-8"><title>Receipt '+esc(sale.ref)+'</title><style>body{font:14px Arial,sans-serif;color:#172641;padding:28px;max-width:360px;margin:auto}.brand{text-align:center;border-bottom:1px dashed #aab3c1;padding-bottom:18px}.brand strong{font-size:22px}.brand small{display:block;color:#66748a;margin-top:4px}.business{text-align:center;margin:18px 0}.muted{color:#66748a;font-size:12px}.line{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #edf0f4}.total{font-size:19px;font-weight:bold;border-top:2px solid #172641;margin-top:10px;padding-top:14px}.thanks{text-align:center;margin-top:28px;font-size:12px;color:#66748a}@media print{body{padding:8px}}</style></head><body><header class="brand"><strong>SMART BIZ</strong><small>by IMENA Tech Hub</small></header><section class="business"><strong>'+esc(activeBusiness.name)+'</strong><div class="muted">Sales receipt</div></section><div class="line"><span>Receipt</span><strong>'+esc(sale.ref)+'</strong></div><div class="line"><span>Date</span><span>'+esc(dateText(sale.date))+'</span></div><div class="line"><span>Customer</span><span>'+esc(customer?.name||"Walk-in customer")+'</span></div><div class="line"><span>Items</span><span>'+esc(sale.item)+'</span></div><div class="line"><span>Subtotal</span><span>'+esc(money(sale.subtotal??sale.amount))+'</span></div><div class="line"><span>Discount</span><span>'+esc(money(sale.discount||0))+'</span></div><div class="line"><span>Payment</span><span>'+esc(String(sale.payment).replaceAll("_"," "))+'</span></div><div class="line total"><span>Total</span><span>'+esc(money(sale.amount))+'</span></div><p class="thanks">Thank you for your business.<br>Smarter Business. Simpler Operations.</p></body></html>';
 w.document.open();w.document.write(html);w.document.close();w.onload=()=>{w.focus();w.print();};
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const msg=(id,s,ok=false)=>{const e=$(id);if(e){e.textContent=s;e.style.color=ok?"#21835f":"#b45309";}};
const toast=s=>{const e=$("toast");e.textContent=s;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2800);};
$("year").textContent=new Date().getFullYear();
$("todayLabel").textContent=new Date().toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"});

function authModeSet(mode){
 authMode=mode;
 const recovery=mode==="recovery",forgot=mode==="forgot",signup=mode==="signup";
 $("accountTypeLabel").classList.toggle("hidden",!signup);
 $("authTitle").textContent=signup?"Create your account":recovery?"Choose a new password":forgot?"Reset your password":"Welcome back";
 $("authSubtitle").textContent=signup?"Start managing your business with Smart Biz.":recovery?"Enter and confirm your new password.":forgot?"Enter the email address linked to your Smart Biz account. We'll send you a secure reset link.":"Sign in to manage your business securely.";
 $("authSubmit").textContent=signup?"Create account":recovery?"Save new password":forgot?"Send reset link":"Sign in";
 $("authPassword").parentElement.classList.toggle("hidden",forgot);
 $("authPassword").required=!forgot;
 $("authPassword").autocomplete=signup||recovery?"new-password":"current-password";
 $("authPassword").placeholder=recovery?"New password":"At least 6 characters";
 $("authPasswordConfirmLabel").classList.toggle("hidden",!recovery);
 $("authPasswordConfirm").required=recovery;
 $("authPasswordConfirm").value="";
 $("forgotPasswordBtn").classList.toggle("hidden",signup||forgot||recovery);
 $("authToggle").textContent=signup?"Already have an account? Sign in":forgot||recovery?"Back to sign in":"New to Smart Biz? Create an account";
 msg("authMessage","");
}
function showAuth(){$("appShell").classList.add("hidden");$("setupScreen").classList.add("hidden");$("authScreen").classList.remove("hidden");}
function hasRecoveryRedirect(){const query=new URLSearchParams(window.location.search),hash=new URLSearchParams(window.location.hash.replace(/^#/,""));return query.get("auth")==="recovery"||query.get("type")==="recovery"||hash.get("type")==="recovery";}
function showSetup(){$("appShell").classList.add("hidden");$("authScreen").classList.add("hidden");$("setupScreen").classList.remove("hidden");}
function subscribeInventoryUpdates(){
 if(inventoryChannel){db.removeChannel(inventoryChannel);inventoryChannel=null;}
 if(inventoryRefreshInterval){clearInterval(inventoryRefreshInterval);inventoryRefreshInterval=null;}
 if(inventoryRefreshTimer){clearTimeout(inventoryRefreshTimer);inventoryRefreshTimer=null;}
 const canSubscribe=["owner","manager","inventory"].includes(activeRole);
 if(!activeBusiness||(!canSubscribe&&activeRole!=="cashier"))return;
 const businessId=activeBusiness.id;
 if(canSubscribe){
 inventoryChannel=db.channel("inventory-live-"+businessId)
  .on("postgres_changes",{event:"UPDATE",schema:"public",table:"products",filter:"business_id=eq."+businessId},()=>{
   clearTimeout(inventoryRefreshTimer);
   inventoryRefreshTimer=setTimeout(()=>loadData().catch(err=>console.error("Live inventory refresh failed:",err)),200);
  })
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"products",filter:"business_id=eq."+businessId},()=>{
   clearTimeout(inventoryRefreshTimer);
   inventoryRefreshTimer=setTimeout(()=>loadData().catch(err=>console.error("Live inventory refresh failed:",err)),200);
  })
  .subscribe((status,error)=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.error("Inventory live updates:",status,error);});
 }
 // Realtime is the primary update path; this lightweight fallback catches missed events.
 inventoryRefreshInterval=setInterval(()=>{
  if(document.visibilityState==="visible")loadData().catch(err=>console.error("Inventory fallback refresh failed:",err));
 },15000);
}
async function startWorkspace(user){
 sessionUser=user;
 const m=await db.from("business_members").select("business_id,role").eq("user_id",user.id);
 if(m.error)throw m.error;
 if(!m.data?.length){showSetup();return;}
 const b=await db.from("businesses").select("*").in("id",m.data.map(x=>x.business_id));
 if(b.error)throw b.error;
 if(!b.data?.length){showSetup();return;}
 activeBusiness=b.data[0];
 activeRole=m.data.find(x=>x.business_id===activeBusiness.id)?.role||"staff";
 const rolePages={owner:["overview","sales","inventory","customers","credit","expenses","reports","team","attendance","purchases","suppliers","bookings","reminders","qr"],manager:["overview","sales","inventory","customers","credit","expenses","reports","attendance","purchases","suppliers","bookings","reminders","qr"],cashier:["overview","sales","customers","credit","attendance","bookings","reminders","qr"],inventory:["overview","inventory","purchases","suppliers","attendance","qr"],staff:["overview","attendance","bookings","reminders","qr"]};
 const allowedPages=(rolePages[activeRole]||["overview"]).filter(moduleEnabled);
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("hidden",!allowedPages.includes(b.dataset.page)));
 if(!allowedPages.includes(currentPage))currentPage="overview";
 $("appShell").classList.remove("hidden");$("authScreen").classList.add("hidden");$("setupScreen").classList.add("hidden");
 document.querySelector(".profile strong").textContent=activeBusiness.name;
 document.querySelector(".profile small").textContent=(m.data.find(x=>x.business_id===activeBusiness.id)?.role||"member")+" workspace";
 await loadData();
 subscribeInventoryUpdates();
}
async function loadData(){
 const id=activeBusiness.id;
 const canSeeProducts=["owner","manager","inventory","cashier"].includes(activeRole);
 const canSeeSales=["owner","manager","cashier"].includes(activeRole);
 const canSeeCustomers=["owner","manager","cashier"].includes(activeRole);
 const canSeeExpenses=["owner","manager"].includes(activeRole);
 const canSeePurchases=["owner","manager","inventory"].includes(activeRole);
 const canSeeCredit=["owner","manager","cashier"].includes(activeRole);
 const empty={data:[],error:null};
 const q=await Promise.all([
  canSeeProducts?(activeRole==="cashier"?db.rpc("get_sale_catalog",{p_business_id:id}):db.from("products").select("id,name,category,selling_price,purchase_price,stock_quantity,low_stock_threshold,is_active").eq("business_id",id).eq("is_active",true).order("name")):Promise.resolve(empty),
  canSeeSales?db.from("sales").select("*").eq("business_id",id).order("sold_at",{ascending:false}):Promise.resolve(empty),
  canSeeCustomers?db.from("customers").select("*").eq("business_id",id).order("name"):Promise.resolve(empty),
  canSeeExpenses?db.from("expenses").select("*").eq("business_id",id).order("expense_date",{ascending:false}):Promise.resolve(empty),
  canSeeSales?db.from("sale_items").select("*").eq("business_id",id):Promise.resolve(empty),
  canSeePurchases?db.from("suppliers").select("*").eq("business_id",id).order("name"):Promise.resolve(empty),
  canSeePurchases?db.from("purchases").select("*,suppliers(name),purchase_items(item_name,quantity,unit_cost)").eq("business_id",id).order("purchased_at",{ascending:false}):Promise.resolve(empty),
  canSeeCredit?db.from("customer_payments").select("*").eq("business_id",id).order("received_at",{ascending:false}):Promise.resolve(empty),
  db.from("staff_attendance").select("*").eq("business_id",id).order("check_in",{ascending:false}).limit(150),
  db.from("dining_tables").select("*").eq("business_id",id).order("created_at"),
  db.from("qr_orders").select("*,qr_order_items(*)").eq("business_id",id).order("placed_at",{ascending:false}).limit(100),
  db.from("qr_assets").select("*").eq("business_id",id).order("created_at",{ascending:false}),
  db.from("bookings").select("*").eq("business_id",id).order("starts_at",{ascending:false}).limit(300),
  db.from("business_events").select("id,event_type,entity_type,summary,metadata,occurred_at").eq("business_id",id).order("occurred_at",{ascending:false}).limit(12),
  db.from("public_store_orders").select("*").eq("business_id",id).order("created_at",{ascending:false}).limit(100),
  db.from("public_store_order_items").select("*").eq("business_id",id).order("created_at")
 ]);
 for(const x of q)if(x.error)throw x.error;
 const items=q[4].data||[];data.saleItems=items.map(i=>({saleId:i.sale_id,productId:i.product_id,name:i.item_name,quantity:+i.quantity,unitPrice:+i.unit_price,lineTotal:+i.line_total}));
 data.products=(q[0].data||[]).map(p=>({id:p.id||p.product_id,name:p.name,category:p.category||"",price:+p.selling_price,cost:+(p.purchase_price||0),stock:+p.stock_quantity,threshold:+p.low_stock_threshold}));
 data.sales=(q[1].data||[]).map(s=>({id:s.id,ref:s.receipt_number,date:s.sold_at,customerId:s.customer_id,item:items.filter(i=>i.sale_id===s.id).map(i=>i.item_name+" × "+i.quantity).join(", ")||"Sale",subtotal:+s.subtotal,discount:+s.discount,amount:+s.total,payment:s.payment_method,status:s.payment_status}));
 data.customers=(q[2].data||[]).map(c=>({id:c.id,name:c.name,phone:c.phone||"",email:c.email||""}));
 data.expenses=(q[3].data||[]).map(e=>({id:e.id,date:e.expense_date,category:e.category||"",description:e.title,amount:+e.amount}));
 data.suppliers=(q[5].data||[]).map(s=>({id:s.id,name:s.name,phone:s.phone||"",email:s.email||"",address:s.address||""}));
 data.purchases=(q[6].data||[]).map(p=>({id:p.id,ref:p.reference,date:p.purchased_at,supplier:p.suppliers?.name||"—",amount:+p.subtotal,items:(p.purchase_items||[]).map(i=>i.item_name+" × "+i.quantity).join(", ")}));
 data.customerPayments=(q[7].data||[]).map(p=>({id:p.id,saleId:p.sale_id,customerId:p.customer_id,amount:+p.amount,method:p.payment_method,reference:p.reference||"",date:p.received_at}));
 data.attendance=(q[8].data||[]).map(a=>({id:a.id,userId:a.user_id,checkIn:a.check_in,checkOut:a.check_out,notes:a.notes||""}));
 data.qrTables=(q[9].data||[]).map(t=>({id:t.id,name:t.table_name,token:t.public_token,active:t.is_active}));
 data.qrOrders=(q[10].data||[]).map(o=>({id:o.id,number:o.order_number,tableId:o.table_id,status:o.status,paymentStatus:o.payment_status,customer:o.customer_name||"",notes:o.notes||"",placedAt:o.placed_at,saleId:o.sale_id,items:o.qr_order_items||[]}));
 data.qrAssets=(q[11].data||[]).map(a=>({id:a.id,type:a.qr_type,label:a.label,content:a.content,description:a.description||"",active:a.is_active,token:a.public_token,scans:+a.scan_count||0,createdAt:a.created_at}));
 data.bookings=(q[12].data||[]).map(b=>({id:b.id,ref:b.booking_reference,name:b.customer_name,phone:b.customer_phone||"",email:b.customer_email||"",service:b.service_name,startsAt:b.starts_at,duration:+b.duration_minutes,partySize:+b.party_size,amount:+b.amount,deposit:+b.deposit,status:b.status,notes:b.notes||""}));
 data.events=(q[13].data||[]).map(e=>({id:e.id,type:e.event_type,entity:e.entity_type,summary:e.summary,metadata:e.metadata||{},at:e.occurred_at}));
 data.storeOrders=(q[14].data||[]).map(o=>({...o,items:(q[15].data||[]).filter(i=>i.order_id===o.id)}));
 renderOverview();if(currentPage!=="overview")renderSection();
}
function creditPaid(saleId){return data.customerPayments.filter(p=>p.saleId===saleId).reduce((n,p)=>n+p.amount,0);}
function creditBalance(sale){return Math.max(0,Number(sale.amount||0)-creditPaid(sale.id));}
function lowStock(){return data.products.filter(p=>p.stock<=p.threshold);}
function drawChart(){
 const chart=$("salesChart");if(!data.sales.length){chart.innerHTML='<div class="chart-empty">Your sales chart will appear here as you record transactions.</div>';return;}
 const buckets=Array(7).fill(0),labels=[];
 for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);labels.push(d.toLocaleDateString("en",{weekday:"short"}));}
 data.sales.forEach(s=>{const d=new Date(s.date),diff=Math.floor((new Date().setHours(0,0,0,0)-new Date(d).setHours(0,0,0,0))/86400000);if(diff>=0&&diff<7)buckets[6-diff]+=s.amount;});
 const max=Math.max(...buckets,1);
 chart.innerHTML='<div class="bar-set">'+buckets.map((v,i)=>'<div class="bar-column"><div class="bar" title="'+money(v)+'" style="height:'+Math.max(v?5:0,v/max*78)+'%"></div><span class="bar-label">'+labels[i]+'</span></div>').join("")+'</div>';
}
function renderOverview(){
 $("totalSales").textContent=money(total(data.sales));$("totalOrders").textContent=data.sales.length;
 $("totalProducts").textContent=data.products.length;$("totalExpenses").textContent=money(total(data.expenses));
 $("lowStockText").textContent=lowStock().length;$("salesCount").textContent=data.sales.length;
 const body=$("recentSales");body.innerHTML="";
 data.sales.slice(0,5).forEach(s=>{const tr=document.createElement("tr");tr.innerHTML="<td>"+esc(s.ref)+"</td><td>"+dateText(s.date)+"</td><td>"+esc(s.item)+"</td><td>"+esc(s.payment)+"</td><td class=\"align-right\">"+money(s.amount)+"</td>";body.appendChild(tr);});
 $("salesEmpty").classList.toggle("hidden",data.sales.length>0);
 const stock=$("stockSummary");stock.innerHTML="";
 [{label:"In stock",count:data.products.filter(p=>p.stock>p.threshold).length,cls:""},{label:"Low stock",count:lowStock().filter(p=>p.stock>0).length,cls:"warning"},{label:"Out of stock",count:data.products.filter(p=>p.stock===0).length,cls:"danger"}].forEach(g=>{const row=document.createElement("div");row.innerHTML='<div class="stock-line-head"><span>'+g.label+'</span><strong>'+g.count+' products</strong></div><div class="progress"><span class="'+g.cls+'" style="width:'+(data.products.length?Math.max(3,g.count/data.products.length*100):0)+'%"></span></div>';stock.appendChild(row);});
 drawChart();renderActivityFeed();
 if(activeRole==="cashier"){
  $("totalProducts").textContent="—";$("totalExpenses").textContent="—";$("lowStockText").textContent="—";
  $("stockSummary").innerHTML='<p class="muted">Inventory details are restricted to inventory staff.</p>';
  $("stockSummary").parentElement.classList.add("hidden");
 }else{$("stockSummary").parentElement.classList.remove("hidden");}
}
function renderActivityFeed(){
 const host=$("businessActivityFeed");if(!host)return;
 const events=data.events||[];
 if(!events.length){host.innerHTML='<div class="empty-state">Your business activity will appear here automatically as sales, stock movements, payments, bookings and staff actions are processed.</div>';return;}
 host.innerHTML='<div class="activity-feed">'+events.map(e=>{const when=new Date(e.at);const time=when.toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});const label=String(e.type||"activity").split(".").map(x=>x.replaceAll("_"," ")).join(" · ");return '<div class="activity-row"><span class="activity-dot"></span><div class="activity-copy"><strong>'+esc(e.summary)+'</strong><small>'+esc(label)+' · '+esc(time)+'</small></div></div>';}).join("")+'</div>';
}
const industryModules={retail:["overview","sales","inventory","customers","credit","expenses","purchases","suppliers","reports","team","attendance","qr"],restaurant:["overview","sales","inventory","customers","credit","expenses","purchases","suppliers","reports","team","attendance","bookings","reminders","qr"],hotel:["overview","sales","inventory","customers","credit","expenses","purchases","suppliers","reports","team","attendance","bookings","reminders","qr"],mall:["overview","sales","inventory","customers","expenses","purchases","suppliers","reports","team","attendance","qr"],salon:["overview","sales","inventory","customers","credit","expenses","reports","team","attendance","bookings","reminders","qr"],services:["overview","sales","customers","credit","expenses","reports","team","attendance","bookings","reminders","qr"],mixed:["overview","sales","inventory","customers","credit","expenses","purchases","suppliers","reports","team","attendance","bookings","reminders","qr"],other:["overview","sales","inventory","customers","credit","expenses","purchases","suppliers","reports","team","attendance","bookings","reminders","qr"]};
function modulesForIndustry(type,activities=[]){const base=[...(industryModules[type]||industryModules.other)];if(activities.includes("appointments")||activities.includes("rentals")||activities.includes("events")){if(!base.includes("bookings"))base.push("bookings");if(!base.includes("reminders"))base.push("reminders");}if(activities.includes("online_sales")||activities.includes("delivery"))if(!base.includes("qr"))base.push("qr");return [...new Set(base)];}
function moduleEnabled(page){const configured=activeBusiness?.enabled_modules;return !Array.isArray(configured)||configured.length===0||configured.includes(page);}
const pages={overview:["Overview","Here’s what’s happening with your business today."],sales:["Sales","Track transactions and keep your sales records organized."],inventory:["Inventory","Add products, update selling prices, monitor stock levels and manage stock movements."],customers:["Customers","Keep useful customer details in one place."],expenses:["Expenses","Record and review your business spending."],reports:["Reports","A simple snapshot of your business performance."],team:["Team","Invite employees and manage their workspace roles."],purchases:["Purchases","Record supplier deliveries and automatically update stock."],suppliers:["Suppliers","Keep supplier contacts and purchasing details organized."],credit:["Customer credit","Track outstanding balances and record customer repayments."],attendance:["Staff attendance","Check in and out, and review attendance records."],bookings:["Bookings & Reservations","Schedule appointments, reservations and customer visits."],reminders:["Reminders","Prepare customer reminders for upcoming bookings and unpaid balances."],qr:["QR & Smart Access","Manage reusable QR codes and customer orders."]};
function navigate(page){
 const rolePages={owner:["overview","sales","inventory","customers","credit","expenses","reports","team","attendance","purchases","suppliers","bookings","reminders","qr"],manager:["overview","sales","inventory","customers","credit","expenses","reports","attendance","purchases","suppliers","bookings","reminders","qr"],cashier:["overview","sales","customers","credit","attendance","bookings","reminders","qr"],inventory:["overview","inventory","purchases","suppliers","attendance","reminders","qr"],staff:["overview","attendance","bookings","reminders","qr"]};
 if(!(rolePages[activeRole]||["overview"]).includes(page)||!moduleEnabled(page)){toast("Your employee role does not have access to this section.");return;}
 currentPage=page;document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 $("pageCrumb").textContent=pages[page][0];$("pageTitle").innerHTML=pages[page][0]+(page==="overview"?' <span class="wave">✦</span>':"");
 $("pageSubtitle").textContent=pages[page][1];$("overviewPage").classList.toggle("hidden",page!=="overview");$("genericPage").classList.toggle("hidden",page==="overview");
 if(page!=="overview")renderSection();$("sidebar").classList.remove("open");
}

function renderCreditPage(c){
 const creditSales=data.sales.filter(s=>s.payment==="credit"&&s.customerId);
 const outstanding=creditSales.filter(s=>creditBalance(s)>0);
 const totalDue=outstanding.reduce((n,s)=>n+creditBalance(s),0);
 const totalCollected=creditSales.reduce((n,s)=>n+creditPaid(s.id),0);
 const cards='<div class="metric-grid"><article class="metric-card"><div class="metric-top">Outstanding balance</div><div class="metric-value">'+money(totalDue)+'</div></article><article class="metric-card"><div class="metric-top">Collected against credit</div><div class="metric-value">'+money(totalCollected)+'</div></article><article class="metric-card"><div class="metric-top">Unpaid credit sales</div><div class="metric-value">'+outstanding.length+'</div></article></div>';
 const rows=outstanding.map(s=>{const customer=data.customers.find(x=>x.id===s.customerId);return '<tr><td>'+dateText(s.date)+'</td><td>'+esc(customer?.name||"Customer")+'</td><td>'+esc(s.ref)+'</td><td>'+money(s.amount)+'</td><td>'+money(creditPaid(s.id))+'</td><td><strong>'+money(creditBalance(s))+'</strong></td><td><button class="text-button" data-collect-sale="'+esc(s.id)+'">Record payment</button></td></tr>';}).join("");
 const payments=data.customerPayments.map(p=>{const sale=data.sales.find(s=>s.id===p.saleId);const customer=data.customers.find(x=>x.id===p.customerId);return '<tr><td>'+dateText(p.date)+'</td><td>'+esc(customer?.name||"Customer")+'</td><td>'+esc(sale?.ref||"—")+'</td><td>'+esc(p.method.replaceAll("_"," "))+'</td><td>'+esc(p.reference||"—")+'</td><td>'+money(p.amount)+'</td></tr>';}).join("");
 c.innerHTML=cards+'<h3 style="margin:22px 0 10px">Outstanding customer balances</h3>'+(rows?'<div class="table-scroll"><table><thead><tr><th>DATE</th><th>CUSTOMER</th><th>SALE REF</th><th>SALE TOTAL</th><th>PAID</th><th>BALANCE</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty-box">No outstanding customer credit. Credit sales will appear here.</div>')+'<h3 style="margin:24px 0 10px">Payment history</h3>'+(payments?'<div class="table-scroll"><table><thead><tr><th>DATE</th><th>CUSTOMER</th><th>SALE REF</th><th>METHOD</th><th>REFERENCE</th><th>AMOUNT</th></tr></thead><tbody>'+payments+'</tbody></table></div>':'<div class="empty-box">Customer repayments will appear here.</div>');
 c.querySelectorAll("[data-collect-sale]").forEach(b=>b.addEventListener("click",()=>{openModal("customer_payment");$("f_sale_id").value=b.dataset.collectSale;const sale=data.sales.find(s=>s.id===b.dataset.collectSale);$("f_amount").max=creditBalance(sale);$("f_amount").placeholder="Up to "+creditBalance(sale).toLocaleString("en-US");}));
}
function optionLabel(field,value){
 if(field==="stock_product"||field==="product_id")return esc(data.products.find(p=>p.id===value)?.name||"Product");
 if(field==="supplier_id")return esc(data.suppliers.find(s=>s.id===value)?.name||"Supplier");
 if(field==="sale_id"){const s=data.sales.find(x=>x.id===value);return s?esc(s.ref+" · "+(data.customers.find(c=>c.id===s.customerId)?.name||"Customer")+" · Due "+money(creditBalance(s))):"Choose credit sale";}
 return value===""?"No option selected":esc(String(value).replaceAll("_"," "));
}


function renderReports(c){
 const period=document.getElementById("reportPeriod")?.value||"month";
 const start=new Date();start.setHours(0,0,0,0);
 if(period==="7")start.setDate(start.getDate()-6);
 else if(period==="month")start.setDate(1);
 else if(period==="year")start.setMonth(0,1);
 else if(period==="all")start.setTime(0);
 const inPeriod=d=>period==="all"||new Date(d)>=start;
 const sales=data.sales.filter(x=>inPeriod(x.date)),expenses=data.expenses.filter(x=>inPeriod(x.date));
 const revenue=sales.reduce((n,x)=>n+x.amount,0),expenseTotal=expenses.reduce((n,x)=>n+x.amount,0);
 const saleIds=new Set(sales.map(x=>x.id));
 const cost=sales.reduce((n,s)=>n+data.saleItems.filter(i=>i.saleId===s.id&&i.productId).reduce((a,i)=>a+i.quantity*(data.products.find(p=>p.id===i.productId)?.cost||0),0),0);
 const gross=revenue-cost,net=gross-expenseTotal;
 const creditSales=data.sales.filter(x=>x.payment==="credit"&&x.customerId);
 const due=creditSales.reduce((n,x)=>n+creditBalance(x),0);
 const stockValue=data.products.reduce((n,p)=>n+p.stock*p.cost,0);
 const fmt=n=>money(n),paymentMap={},expenseMap={},productMap={};
 sales.forEach(x=>paymentMap[x.payment]=(paymentMap[x.payment]||0)+x.amount);
 expenses.forEach(x=>expenseMap[x.category||"Uncategorised"]=(expenseMap[x.category||"Uncategorised"]||0)+x.amount);
 data.saleItems.filter(i=>saleIds.has(i.saleId)).forEach(i=>productMap[i.name]=(productMap[i.name]||0)+i.quantity);
 const list=(obj,qty)=>Object.entries(obj).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td class="align-right">'+(qty?v.toLocaleString("en-US"):fmt(v))+'</td></tr>').join("");
 c.innerHTML='<div class="data-toolbar"><label for="reportPeriod">Reporting period</label><select class="search-input" id="reportPeriod" style="max-width:190px"><option value="today" '+(period==="today"?"selected":"") +'>Today</option><option value="7" '+(period==="7"?"selected":"") +'>Last 7 days</option><option value="month" '+(period==="month"?"selected":"") +'>This month</option><option value="year" '+(period==="year"?"selected":"") +'>This year</option><option value="all" '+(period==="all"?"selected":"") +'>All time</option></select></div>'+
 '<div class="metric-grid"><article class="metric-card"><div class="metric-top">Sales revenue</div><div class="metric-value">'+fmt(revenue)+'</div><div class="metric-foot">'+sales.length+' transactions</div></article><article class="metric-card"><div class="metric-top">Cost of goods (estimate)</div><div class="metric-value">'+fmt(cost)+'</div></article><article class="metric-card"><div class="metric-top">Gross profit (estimate)</div><div class="metric-value">'+fmt(gross)+'</div></article><article class="metric-card"><div class="metric-top">Expenses</div><div class="metric-value">'+fmt(expenseTotal)+'</div></article><article class="metric-card"><div class="metric-top">Net operating result (estimate)</div><div class="metric-value">'+fmt(net)+'</div></article><article class="metric-card"><div class="metric-top">Customer credit outstanding</div><div class="metric-value">'+fmt(due)+'</div></article></div>'+
 '<div class="content-grid"><section class="panel"><div class="panel-heading"><div><h2>Sales by payment method</h2><p>Recorded sales in selected period</p></div></div><div class="table-scroll"><table><thead><tr><th>METHOD</th><th class="align-right">TOTAL</th></tr></thead><tbody>'+(Object.keys(paymentMap).length?list(paymentMap):'<tr><td colspan="2">No sales in this period.</td></tr>')+'</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>Expenses by category</h2><p>Spending in selected period</p></div></div><div class="table-scroll"><table><thead><tr><th>CATEGORY</th><th class="align-right">TOTAL</th></tr></thead><tbody>'+(Object.keys(expenseMap).length?list(expenseMap):'<tr><td colspan="2">No expenses in this period.</td></tr>')+'</tbody></table></div></section></div>'+
 '<div class="content-grid"><section class="panel"><div class="panel-heading"><div><h2>Best-selling items</h2><p>Quantity sold in selected period</p></div></div><div class="table-scroll"><table><thead><tr><th>ITEM</th><th class="align-right">QUANTITY</th></tr></thead><tbody>'+(Object.keys(productMap).length?list(productMap,true):'<tr><td colspan="2">No items sold.</td></tr>')+'</tbody></table></div></section><section class="panel"><div class="panel-heading"><div><h2>Inventory snapshot</h2><p>Current stock position</p></div></div><div class="table-scroll"><table><tbody><tr><td>Products tracked</td><td class="align-right">'+data.products.length+'</td></tr><tr><td>Low / out of stock</td><td class="align-right">'+lowStock().length+'</td></tr><tr><td>Stock value at current purchase cost</td><td class="align-right">'+fmt(stockValue)+'</td></tr><tr><td>Outstanding customer credit</td><td class="align-right">'+fmt(due)+'</td></tr></tbody></table></div></section></div>'+
 '<p style="color:#8994a6;font-size:11px">Profit is estimated using current product purchase prices. Custom services/items without a linked stock product are excluded from cost of goods. Inventory value uses current stock and purchase prices. Purchases are not counted again as expenses.</p>';
 $("reportPeriod").addEventListener("change",()=>renderReports(c));
}

function renderAttendance(c=$("sectionContent")){
 const own=data.attendance.filter(a=>a.userId===sessionUser.id);
 const open=own.find(a=>!a.checkOut);
 const canViewAll=["owner","manager"].includes(activeRole);
 const rows=(canViewAll?data.attendance:own).map(a=>'<tr><td>'+esc(a.userId===sessionUser.id?"You":a.userId.slice(0,8)+"…")+'</td><td>'+dateText(a.checkIn)+'</td><td>'+new Date(a.checkIn).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})+'</td><td>'+(a.checkOut?new Date(a.checkOut).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}):'<span class="status low">On shift</span>')+'</td><td>'+(a.checkOut?Math.max(0,Math.round((new Date(a.checkOut)-new Date(a.checkIn))/60000))+" min":"—")+'</td></tr>').join("");
 $("sectionTitle").textContent="Staff attendance";$("sectionDescription").textContent="Record your working hours and review attendance.";
 $("sectionAddBtn").classList.add("hidden");
 c.innerHTML='<div class="metric-grid"><article class="metric-card"><div class="metric-top">Your attendance</div><div class="metric-value">'+(open?"On shift":"Off shift")+'</div><div class="metric-foot">'+(open?"Checked in at "+new Date(open.checkIn).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}):"You have not checked in yet")+'</div></article><article class="metric-card"><div class="metric-top">Your recorded shifts</div><div class="metric-value">'+own.length+'</div><div class="metric-foot">Attendance records</div></article></div><div style="display:flex;gap:10px;flex-wrap:wrap;margin:18px 0"><button class="button button-primary" id="attendanceAction">'+(open?"Check out":"Check in")+'</button></div><h3 style="margin:18px 0 10px">'+(canViewAll?"Team attendance history":"Your attendance history")+'</h3>'+(rows?'<div class="table-scroll"><table><thead><tr><th>EMPLOYEE</th><th>DATE</th><th>CHECK IN</th><th>CHECK OUT</th><th>DURATION</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty-box">No attendance records yet. Check in to start your first shift.</div>');
 $("attendanceAction").addEventListener("click",async()=>{
  const btn=$("attendanceAction");btn.disabled=true;
  try{
   if(open){const r=await db.from("staff_attendance").update({check_out:new Date().toISOString()}).eq("id",open.id).eq("user_id",sessionUser.id).is("check_out",null).select("id");if(r.error)throw r.error;if(!r.data?.length)throw new Error("This shift was already closed. Refresh and try again.");}
   else{const r=await db.from("staff_attendance").insert({business_id:activeBusiness.id,user_id:sessionUser.id}).select("id");if(r.error)throw r.error;}
   await loadData();toast(open?"You have checked out successfully.":"You have checked in successfully.");
  }catch(err){toast(err.message||"Attendance could not be saved.");}finally{btn.disabled=false;}
 });
}

function qrOrderTotal(o){return (o.items||[]).reduce((n,i)=>n+Number(i.line_total||0),0);}
function renderQrPage(c=$("sectionContent")){
 $("sectionTitle").textContent="QR & Smart Access Centre";
 $("sectionDescription").textContent="One place for every QR code your business uses — payments, products, customers, staff, bookings and table orders.";
 $("sectionAddBtn").classList.toggle("hidden",!["owner","manager"].includes(activeRole));
 $("sectionAddBtn").textContent="＋ Create QR code";
 const tables=data.qrTables||[],assets=data.qrAssets||[];
 const activeOrders=(data.qrOrders||[]).filter(o=>!["served","cancelled"].includes(o.status));
 const typeNames={payment:"Payment",product:"Product",receipt:"Receipt / Invoice",attendance:"Staff attendance",checkin:"Customer check-in",booking:"Booking",business:"Business profile",wifi:"Guest Wi-Fi",promotion:"Promotion / Loyalty",custom:"Custom"};
 const assetCards=assets.map(a=>'<article class="metric-card" style="min-width:220px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>'+esc(a.label)+'</strong><span class="status '+(a.active?"":"low")+'">'+(a.active?"Active":"Paused")+'</span></div><div class="muted" style="font-size:12px;margin-top:5px">'+esc(typeNames[a.type]||a.type)+'</div><div id="qra_'+esc(a.id)+'" style="display:flex;justify-content:center;padding:12px;background:#fff;margin:12px 0;border-radius:10px"></div><div class="muted" style="font-size:11px;word-break:break-word">'+esc(a.description||a.content.slice(0,100))+'</div><div class="muted" style="font-size:11px;margin-top:4px">Scans: '+a.scans+'</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="text-button" data-asset-copy="'+esc(a.id)+'">Copy QR link</button><button class="text-button" data-asset-download="'+esc(a.id)+'">Download QR</button>'+(["owner","manager"].includes(activeRole)?'<button class="text-button" data-asset-toggle="'+esc(a.id)+'">'+(a.active?"Pause":"Activate")+'</button>':'')+'</div></article>').join("");
 const tableCards=tables.map(t=>'<article class="metric-card" style="min-width:220px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>'+esc(t.name)+'</strong><span class="status '+(t.active?"":"low")+'">'+(t.active?"Active":"Paused")+'</span></div><div class="muted" style="font-size:12px;margin-top:5px">Table ordering</div><div id="qr_'+esc(t.id)+'" style="display:flex;justify-content:center;padding:12px;background:#fff;margin:12px 0;border-radius:10px"></div><div class="muted" style="word-break:break-all;font-size:11px">'+esc(location.origin+'/?qr='+t.token)+'</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="text-button" data-qr-copy="'+esc(t.id)+'">Copy link</button>'+(["owner","manager"].includes(activeRole)?'<button class="text-button" data-qr-toggle="'+esc(t.id)+'">'+(t.active?"Pause QR":"Activate QR")+'</button>':'')+'</div></article>').join("");
 const orderCards=activeOrders.map(o=>{
  const items=o.items.map(i=>'<li>'+esc(i.item_name)+' × '+Number(i.quantity)+' — '+money(i.line_total)+'</li>').join("");
  const controls=o.status==="new"?'<button class="button button-primary" data-qr-status="preparing" data-order="'+esc(o.id)+'">Start preparing</button>':o.status==="preparing"?'<button class="button button-primary" data-qr-status="ready" data-order="'+esc(o.id)+'">Mark ready</button>':(["owner","manager","cashier"].includes(activeRole)?'<label style="display:flex;gap:6px;align-items:center;font-size:12px">Payment <select data-qr-payment="'+esc(o.id)+'" class="search-input"><option value="cash">Cash</option><option value="mobile_money">Mobile Money</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label><button class="button button-primary" data-qr-complete="'+esc(o.id)+'">Complete & record sale</button>':'<span class="muted">Ready for cashier to complete</span>');
  return '<article class="panel" style="padding:16px;margin:12px 0"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><strong>'+esc(o.number)+'</strong><div class="muted">'+esc(tables.find(t=>t.id===o.tableId)?.name||"Table")+' · '+dateText(o.placedAt)+'</div></div><span class="status '+(o.status==="ready"?"":"low")+'">'+esc(o.status.toUpperCase())+'</span></div><ul style="padding-left:20px;margin:12px 0">'+items+'</ul>'+(o.customer?'<div class="muted">Customer: '+esc(o.customer)+'</div>':'')+(o.notes?'<div class="muted">Note: '+esc(o.notes)+'</div>':'')+'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px"><strong>'+money(qrOrderTotal(o))+'</strong>'+controls+'<button class="text-button" style="color:#b45309" data-qr-status="cancelled" data-order="'+esc(o.id)+'">Cancel</button></div></article>';
 }).join("");
 const counts={all:assets.length+tables.length,payment:assets.filter(a=>a.type==="payment").length,product:assets.filter(a=>a.type==="product").length,access:assets.filter(a=>["attendance","checkin","booking","wifi"].includes(a.type)).length};
 c.innerHTML='<div class="metric-grid"><article class="metric-card"><div class="metric-top"><span>Saved QR codes</span><span class="metric-symbol blue">▦</span></div><div class="metric-value">'+counts.all+'</div><div class="metric-foot">Reusable codes in this workspace</div></article><article class="metric-card"><div class="metric-top"><span>Payment codes</span><span class="metric-symbol green">↗</span></div><div class="metric-value">'+counts.payment+'</div><div class="metric-foot">Payment links and instructions</div></article><article class="metric-card"><div class="metric-top"><span>Product codes</span><span class="metric-symbol orange">▣</span></div><div class="metric-value">'+counts.product+'</div><div class="metric-foot">Product information shortcuts</div></article><article class="metric-card"><div class="metric-top"><span>Access codes</span><span class="metric-symbol purple">⌁</span></div><div class="metric-value">'+counts.access+'</div><div class="metric-foot">Staff, check-in, bookings and Wi-Fi</div></article></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:24px 0 10px"><div><div class="eyebrow">YOUR QR LIBRARY</div><h2 style="margin:4px 0">Business QR codes</h2><p class="muted">Create a code for a link, payment instruction, Wi-Fi connection or any text.</p></div>'+(["owner","manager"].includes(activeRole)?'<button class="button button-light" id="qrCreateInline">＋ Create QR code</button>':'')+'</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px">'+(assetCards||'<div class="empty-box">No saved QR codes yet. Create your first code above.</div>')+'</div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:28px 0 10px"><div><div class="eyebrow">TABLE ORDERING</div><h2 style="margin:4px 0">Table QR codes</h2><p class="muted">Customers scan a table code to open the menu and order.</p></div>'+(["owner","manager"].includes(activeRole)?'<button class="button button-light" id="qrAddTable">＋ Add table</button>':'')+'</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px">'+(tableCards||'<div class="empty-box">No ordering tables yet. Add a table to generate its QR menu link.</div>')+'</div><div class="eyebrow" style="margin-top:28px">LIVE CUSTOMER ORDERS</div>'+(orderCards||'<div class="empty-box">No open QR orders. New table orders will appear here.</div>')+'<h3 style="margin-top:24px">Recent completed orders</h3>'+(data.qrOrders.filter(o=>["served","cancelled"].includes(o.status)).slice(0,10).map(o=>'<div class="data-toolbar"><strong>'+esc(o.number)+'</strong> · '+esc(o.status)+' · '+money(qrOrderTotal(o))+(o.saleId?' · <span class="muted">Sale recorded</span>':'')+'</div>').join("")||'<div class="muted">No completed QR orders yet.</div>');



 const canManageStore=["owner","manager"].includes(activeRole);
 const storeSlug=activeBusiness.public_slug||"";
 const storeUrl=storeSlug?location.origin+location.pathname+"?store="+encodeURIComponent(storeSlug):"";
 const storeOrders=data.storeOrders||[];
 const storeOrderMarkup=storeOrders.map(o=>{
  const lines=(o.items||[]).map(i=>'<li>'+esc(i.item_name)+' × '+Number(i.quantity)+' — '+money(i.line_total)+'</li>').join("");
  const canChange=["owner","manager","cashier"].includes(activeRole)&&!["completed","rejected","cancelled"].includes(o.status);
  const next=o.status==="pending"?"accepted":o.status==="accepted"?"preparing":o.status==="preparing"?"ready":"completed";
  const finishControls=next==="completed"?'<label style="display:inline-flex;gap:6px;align-items:center;font-size:12px;margin-top:12px">Payment received via <select class="search-input" data-store-payment="'+esc(o.id)+'"><option value="cash">Cash</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="other">Other</option></select></label>':"";
  return '<article class="panel" style="padding:16px;margin:12px 0"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><strong>'+esc(o.order_number)+'</strong><div class="muted">'+dateText(o.created_at)+' · '+esc(o.customer_name||"Guest")+(o.customer_phone?' · '+esc(o.customer_phone):"")+'</div></div><span class="status '+(o.status==="completed"?"":"low")+'">'+esc(o.status.toUpperCase())+'</span></div><ul style="padding-left:20px;margin:12px 0">'+lines+'</ul>'+(o.notes?'<p class="muted">Note: '+esc(o.notes)+'</p>':"")+'<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>'+money(o.subtotal)+'</strong><span class="muted">Payment: '+esc(o.payment_status)+(o.receipt_number?' · Receipt '+esc(o.receipt_number):"")+'</span></div>'+(canChange?finishControls+'<div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><button class="button button-primary" data-store-status="'+esc(o.id)+'" data-next-status="'+next+'">'+(next==="accepted"?"Accept order":next==="preparing"?"Start preparing":next==="ready"?"Mark ready":"Complete & record sale")+'</button><button class="text-button" style="color:#b45309" data-store-status="'+esc(o.id)+'" data-next-status="rejected">Reject</button></div>':"")+'</article>';
 }).join("");
 c.insertAdjacentHTML("beforeend",
 '<section class="panel" style="padding:18px;margin-top:26px"><div class="eyebrow">CUSTOMER CONNECTION</div><h2 style="margin:5px 0">Your public storefront</h2><p class="muted">Give customers a link to browse your active products and send orders directly to this workspace.</p>'+
 (canManageStore?
 '<form id="storefrontSettings" class="form-fields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:14px"><label class="field">Store link name<input class="search-input" id="storeSlug" maxlength="60" pattern="[A-Za-z0-9-]+" placeholder="your-business-name" value="'+esc(storeSlug)+'" required></label><label class="field">Short business description<input class="search-input" id="storeDescription" maxlength="300" placeholder="What do you sell or offer?" value="'+esc(activeBusiness.public_description||"")+'"></label><label class="field" style="display:flex;align-items:center;gap:8px"><input id="storeEnabled" type="checkbox" '+(activeBusiness.public_store_enabled?"checked":"")+'> Make my storefront public</label><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="button button-primary" type="submit">Save storefront</button>'+(storeUrl?'<button class="button button-light" type="button" id="copyStoreLink">Copy customer link</button>':"")+'</div></form>':
 '<p class="muted">Storefront link: '+(storeUrl?'<a href="'+esc(storeUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(storeUrl)+'</a>':"Not configured")+'</p>')+
 (activeBusiness.public_store_enabled&&storeUrl?'<div class="data-toolbar" style="margin-top:14px"><strong>Customer link:</strong> <a href="'+esc(storeUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(storeUrl)+'</a></div>':'<div class="empty-box" style="margin-top:14px">Your storefront is currently private. An owner or manager can enable it above.</div>')+
 '</section><section style="margin-top:26px"><div class="eyebrow">CUSTOMER ORDERS</div><h2 style="margin:5px 0">Orders from your storefront</h2><p class="muted">When payment has been received, complete the order to create a sale, deduct stock and generate a receipt automatically.</p>'+(storeOrderMarkup||'<div class="empty-box">No online customer orders yet. Once your storefront is public, customer orders will appear here.</div>')+'</section>');
 const settings=$("storefrontSettings");
 if(settings)settings.addEventListener("submit",async e=>{
  e.preventDefault();const btn=settings.querySelector('button[type="submit"]');btn.disabled=true;
  const slug=$("storeSlug").value.trim().toLowerCase();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){toast("Use letters, numbers and hyphens in the store link.");btn.disabled=false;return;}
  const result=await db.from("businesses").update({public_slug:slug,public_description:$("storeDescription").value.trim()||null,public_store_enabled:$("storeEnabled").checked}).eq("id",activeBusiness.id).select("*").single();
  if(result.error){toast(result.error.message);btn.disabled=false;return;}
  activeBusiness={...activeBusiness,...result.data};renderQrPage(c);toast("Storefront settings saved.");
 });
 const copyStore=$("copyStoreLink");if(copyStore)copyStore.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(storeUrl);toast("Customer storefront link copied.");}catch(e){toast("Copy was blocked by the browser.");}});
 c.querySelectorAll("[data-store-status]").forEach(b=>b.addEventListener("click",async()=>{
  b.disabled=true;const orderId=b.dataset.storeStatus,next=b.dataset.nextStatus;
  const payment=next==="completed"?c.querySelector('[data-store-payment="'+orderId+'"]')?.value:null;
  const r=await db.rpc("update_public_store_order_status",{p_business_id:activeBusiness.id,p_order_id:orderId,p_status:next,p_payment_method:payment});
  if(r.error){toast(r.error.message);b.disabled=false;return;}
  await loadData();renderQrPage(c);
  toast(next==="completed"?"Sale recorded, stock updated and receipt "+(r.data?.[0]?.receipt_number||"created")+".":"Customer order updated.");
 }));
 if(window.QRCode){assets.forEach(a=>{const el=$("qra_"+a.id);if(el)new QRCode(el,{text:location.origin+location.pathname+"?qra="+a.token,width:156,height:156,colorDark:"#101d36",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});});tables.forEach(t=>{const el=$("qr_"+t.id);if(el&&t.active)new QRCode(el,{text:location.origin+'/?qr='+t.token,width:156,height:156,colorDark:"#101d36",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});});}
 c.querySelectorAll("[data-asset-copy]").forEach(b=>b.addEventListener("click",async()=>{const a=assets.find(x=>x.id===b.dataset.assetCopy);if(a){try{await navigator.clipboard.writeText(location.origin+location.pathname+"?qra="+a.token);toast("QR link copied.");}catch(e){toast("Browser blocked copying. Select the content from the saved code.");}}}));
 c.querySelectorAll("[data-asset-download]").forEach(b=>b.addEventListener("click",()=>{const el=$("qra_"+b.dataset.assetDownload);const canvas=el?.querySelector("canvas");const img=el?.querySelector("img");const url=canvas?.toDataURL("image/png")||img?.src;if(!url){toast("QR image is not ready yet.");return;}const a=document.createElement("a");a.href=url;a.download="smart-biz-qr-"+b.dataset.assetDownload+".png";a.click();}));
 c.querySelectorAll("[data-asset-toggle]").forEach(b=>b.addEventListener("click",async()=>{const a=assets.find(x=>x.id===b.dataset.assetToggle);if(!a)return;const r=await db.from("qr_assets").update({is_active:!a.active,updated_at:new Date().toISOString()}).eq("id",a.id).eq("business_id",activeBusiness.id);if(r.error){toast(r.error.message);return;}await loadData();toast(a.active?"QR code paused.":"QR code activated.");}));
 const create=$("qrCreateInline");if(create)create.addEventListener("click",()=>openModal("qr_asset"));
 const addTable=$("qrAddTable");if(addTable)addTable.addEventListener("click",()=>openModal("qr_table"));
 c.querySelectorAll("[data-qr-copy]").forEach(b=>b.addEventListener("click",async()=>{const t=tables.find(x=>x.id===b.dataset.qrCopy);if(t){try{await navigator.clipboard.writeText(location.origin+'/?qr='+t.token);toast("QR menu link copied.");}catch(e){toast("Copy was blocked by the browser. Use the displayed link.");}}}));
 c.querySelectorAll("[data-qr-toggle]").forEach(b=>b.addEventListener("click",async()=>{const t=tables.find(x=>x.id===b.dataset.qrToggle);if(!t)return;const r=await db.rpc("set_qr_table_active",{p_business_id:activeBusiness.id,p_table_id:t.id,p_is_active:!t.active});if(r.error){toast(r.error.message);return;}await loadData();toast(t.active?"QR table paused.":"QR table activated.");}));
 c.querySelectorAll("[data-qr-status]").forEach(b=>b.addEventListener("click",async()=>{const r=await db.rpc("update_qr_order_status",{p_business_id:activeBusiness.id,p_order_id:b.dataset.order,p_status:b.dataset.qrStatus});if(r.error){toast(r.error.message);return;}await loadData();toast("Order updated.");}));
 c.querySelectorAll("[data-qr-complete]").forEach(b=>b.addEventListener("click",async()=>{const method=c.querySelector('[data-qr-payment="'+b.dataset.qrComplete+'"]').value;b.disabled=true;const r=await db.rpc("complete_qr_order",{p_business_id:activeBusiness.id,p_order_id:b.dataset.qrComplete,p_payment_method:method});if(r.error){toast(r.error.message);b.disabled=false;return;}await loadData();toast("Order completed. Sale and stock updated; receipt "+r.data?.[0]?.receipt_number);}));
}

async function startPublicStoreGuest(){
 $("authScreen").classList.add("hidden");$("setupScreen").classList.add("hidden");$("appShell").classList.add("hidden");$("qrGuestScreen").classList.remove("hidden");
 const host=$("qrGuestContent");host.innerHTML='<div class="empty-box">Loading business storefront…</div>';
 try{
  const r=await db.rpc("get_public_store",{p_slug:publicStoreSlug});if(r.error)throw r.error;
  publicStoreData=r.data;if(!publicStoreData)throw new Error("This storefront is unavailable or has not been published.");
  publicStoreData.products=publicStoreData.products||[];$("qrGuestBusiness").textContent=publicStoreData.business_name;
  renderPublicStore();
 }catch(err){host.innerHTML='<div class="empty-box"><strong>Storefront unavailable</strong><p>'+esc(err.message||"Please check the link and try again.")+'</p></div>';}
}
function renderPublicStore(){
 const host=$("qrGuestContent");if(!publicStoreData)return;
 const products=publicStoreData.products||[];
 const cards=products.map(p=>{const qty=publicStoreCart[p.id]||0;return '<article class="metric-card" style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div style="min-width:0"><strong>'+esc(p.name)+'</strong>'+(p.category?'<div class="muted">'+esc(p.category)+'</div>':"")+(p.description?'<p class="muted" style="margin:5px 0">'+esc(p.description)+'</p>':"")+'<div style="margin-top:6px;font-weight:800">'+money(p.price)+'</div></div><div style="display:flex;gap:8px;align-items:center;flex-shrink:0"><button type="button" class="button button-light" data-store-minus="'+esc(p.id)+'">−</button><strong>'+qty+'</strong><button type="button" class="button button-primary" data-store-plus="'+esc(p.id)+'">＋</button></div></div></article>';}).join("");
 const selected=products.filter(p=>(publicStoreCart[p.id]||0)>0);
 const totalAmount=selected.reduce((sum,p)=>sum+Number(p.price)*publicStoreCart[p.id],0);
 host.innerHTML='<div class="eyebrow">SMART BIZ CUSTOMER STOREFRONT</div><h1 style="font-size:28px;margin:8px 0">'+esc(publicStoreData.business_name)+'</h1>'+(publicStoreData.description?'<p class="muted">'+esc(publicStoreData.description)+'</p>':"")+(publicStoreData.address?'<p class="muted">⌖ '+esc(publicStoreData.address)+'</p>':"")+(publicStoreData.phone?'<p class="muted">☎ '+esc(publicStoreData.phone)+'</p>':"")+'<h2 style="margin:22px 0 10px">Browse products and services</h2>'+(cards||'<div class="empty-box">This business has not added public products or services yet.</div>')+'<section class="panel" style="padding:16px;margin-top:20px"><h2>Your request</h2>'+(selected.length?selected.map(p=>'<div class="data-toolbar">'+esc(p.name)+' × '+publicStoreCart[p.id]+' <strong style="float:right">'+money(Number(p.price)*publicStoreCart[p.id])+'</strong></div>').join(""):'<p class="muted">Add items above to start an order.</p>')+'<div style="display:flex;justify-content:space-between;font-size:18px;margin:14px 0"><strong>Estimated total</strong><strong>'+money(totalAmount)+'</strong></div><label class="field">Your name (optional)<input id="storeCustomerName" class="search-input" maxlength="100" placeholder="Your name"></label><label class="field">Phone number (recommended)<input id="storeCustomerPhone" class="search-input" maxlength="40" type="tel" placeholder="+250..."></label><label class="field">Note or special request (optional)<textarea id="storeCustomerNotes" class="search-input" maxlength="500" rows="2" placeholder="Any details for the business"></textarea></label><button type="button" class="button button-primary" id="submitStoreOrder" style="width:100%;margin-top:12px" '+(selected.length?"":"disabled")+'>Send order request</button><p class="muted" style="font-size:12px;margin-top:10px">This sends a request to the business. Payment is not processed here; the business will confirm availability and payment with you.</p></section><p class="muted" style="text-align:center;font-size:12px;margin-top:18px">Powered by Smart Biz · IMENA Tech Hub</p>';
 host.querySelectorAll("[data-store-plus]").forEach(b=>b.addEventListener("click",()=>{publicStoreCart[b.dataset.storePlus]=(publicStoreCart[b.dataset.storePlus]||0)+1;renderPublicStore();}));
 host.querySelectorAll("[data-store-minus]").forEach(b=>b.addEventListener("click",()=>{publicStoreCart[b.dataset.storeMinus]=Math.max(0,(publicStoreCart[b.dataset.storeMinus]||0)-1);renderPublicStore();}));
 const submit=$("submitStoreOrder");if(submit)submit.addEventListener("click",async()=>{
  submit.disabled=true;const items=products.filter(p=>(publicStoreCart[p.id]||0)>0).map(p=>({product_id:p.id,quantity:publicStoreCart[p.id]}));
  if(!publicStoreRequestToken)publicStoreRequestToken=crypto.randomUUID();
  const result=await db.rpc("submit_public_store_order",{p_slug:publicStoreSlug,p_request_token:publicStoreRequestToken,p_items:items,p_customer_name:$("storeCustomerName").value.trim()||null,p_customer_phone:$("storeCustomerPhone").value.trim()||null,p_notes:$("storeCustomerNotes").value.trim()||null});
  if(result.error){host.querySelector("#submitStoreOrder").disabled=false;toast(result.error.message);return;}
  const order=result.data?.[0];host.innerHTML='<div class="panel" style="padding:26px;text-align:center"><div class="eyebrow">REQUEST SENT</div><h2>Thank you!</h2><p>Your request has been sent to '+esc(publicStoreData.business_name)+'.</p><div style="font-size:25px;font-weight:800;margin:14px 0">'+esc(order?.order_number||"")+'</div><p class="muted">The business will review your request and contact you to confirm availability and payment. This is not a payment confirmation.</p><button class="button button-light" id="storeBackButton">Back to store</button></div>';
  $("storeBackButton").addEventListener("click",()=>{publicStoreCart={};publicStoreRequestToken=null;renderPublicStore();});
 });
}

async function startQrAssetGuest(){
 $("authScreen").classList.add("hidden");$("setupScreen").classList.add("hidden");$("appShell").classList.add("hidden");$("qrGuestScreen").classList.remove("hidden");
 const host=$("qrGuestContent");host.innerHTML='<div class="empty-box">Opening QR destination…</div>';
 try{
  const r=await db.rpc("resolve_qr_asset",{p_token:qrAssetToken});if(r.error)throw r.error;
  const a=r.data?.[0];if(!a)throw new Error("This QR code is inactive or unavailable. Please contact the business.");
  $("qrGuestBusiness").textContent=a.label;
  const isUrl=/^https?:\/\//i.test(a.content);
  const isWifi=a.content.startsWith("WIFI:");
  const names={payment:"PAYMENT",product:"PRODUCT INFORMATION",receipt:"RECEIPT / INVOICE",attendance:"STAFF ATTENDANCE",checkin:"CUSTOMER CHECK-IN",booking:"BOOKING",business:"BUSINESS PROFILE",wifi:"GUEST WI-FI",promotion:"PROMOTION",custom:"SMART BIZ QR"};
  host.innerHTML='<div class="eyebrow">'+esc(names[a.qr_type]||"SMART BIZ QR")+'</div><h2 style="margin:8px 0">'+esc(a.label)+'</h2>'+(a.description?'<p class="muted">'+esc(a.description)+'</p>':"")+(isUrl?'<a class="button button-primary" style="display:inline-flex;margin:14px 0;text-decoration:none" href="'+esc(a.content)+'" target="_blank" rel="noopener noreferrer">'+(a.qr_type==="payment"?"Continue to payment":"Open link")+' ↗</a>':'<div class="panel" style="padding:16px;margin:14px 0;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(a.content)+'</div>')+(isWifi?'<p class="muted">If your device does not connect automatically, copy the Wi-Fi details and enter them in your Wi-Fi settings.</p>':"")+'<p class="muted" style="font-size:12px;margin-top:18px">Powered by Smart Biz · IMENA Tech Hub</p>';
 }catch(err){host.innerHTML='<div class="empty-box"><strong>QR code unavailable</strong><p>'+esc(err.message||"Please contact the business.")+'</p></div>';}
}
async function startQrGuest(){
 $("authScreen").classList.add("hidden");$("setupScreen").classList.add("hidden");$("appShell").classList.add("hidden");$("qrGuestScreen").classList.remove("hidden");
 const host=$("qrGuestContent");host.innerHTML='<div class="empty-box">Loading this table menu…</div>';
 try{
  const r=await db.rpc("get_qr_menu",{p_token:qrToken});if(r.error)throw r.error;
  guestMenu=r.data||[];
  if(!guestMenu.length)throw new Error("This QR menu has no available items yet, or the code is inactive.");
  guestBusinessName=guestMenu[0].business_name;guestTableName=guestMenu[0].table_name;$("qrGuestBusiness").textContent=guestBusinessName;guestMenu=guestMenu.filter(p=>p.product_id);
  if(!guestMenu.length){host.innerHTML='<div class="empty-box"><strong>Menu not set up yet</strong><p>Please ask staff to add products to the business inventory before ordering.</p></div>';return;}
  renderGuestMenu();
 }catch(err){host.innerHTML='<div class="empty-box"><strong>Menu unavailable</strong><p>'+esc(err.message||"Please ask staff for assistance.")+'</p></div>';}
}
function renderGuestMenu(){
 const host=$("qrGuestContent");
 guestCustomerName=$("guestCustomerName")?.value??guestCustomerName;guestOrderNotes=$("guestOrderNotes")?.value??guestOrderNotes;
 const items=guestMenu.map(p=>{const q=guestCart[p.product_id]||0;return '<article class="metric-card" style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div><strong>'+esc(p.product_name)+'</strong><div class="muted">'+esc(p.category||"")+'</div><div style="margin-top:5px;font-weight:700">'+money(p.unit_price)+'</div></div><div style="display:flex;gap:8px;align-items:center"><button type="button" class="button button-light" data-guest-minus="'+esc(p.product_id)+'">−</button><strong>'+q+'</strong><button type="button" class="button button-primary" data-guest-plus="'+esc(p.product_id)+'">＋</button></div></div></article>';}).join("");
 const cart=guestMenu.filter(p=>(guestCart[p.product_id]||0)>0);
 const totalAmount=cart.reduce((n,p)=>n+(guestCart[p.product_id]*Number(p.unit_price)),0);
 host.innerHTML='<div class="eyebrow">TABLE '+esc(guestTableName.toUpperCase())+'</div><h2 style="margin:4px 0 16px">Our menu</h2>'+items+'<div class="panel" style="padding:16px;margin-top:18px"><h3>Your order</h3>'+(cart.length?cart.map(p=>'<div class="data-toolbar">'+esc(p.product_name)+' × '+guestCart[p.product_id]+' <strong style="float:right">'+money(guestCart[p.product_id]*p.unit_price)+'</strong></div>').join(""):'<p class="muted">Add items from the menu to begin.</p>')+'<div style="display:flex;justify-content:space-between;margin:14px 0;font-size:18px"><strong>Total</strong><strong>'+money(totalAmount)+'</strong></div><label class="field">Your name (optional)<input id="guestCustomerName" maxlength="100" placeholder="Name" value="'+esc(guestCustomerName)+'"></label><label class="field">Special request (optional)<textarea id="guestOrderNotes" maxlength="500" rows="2" placeholder="No onions, allergies, etc.">'+esc(guestOrderNotes)+'</textarea></label><button class="button button-primary" id="guestPlaceOrder" style="width:100%" '+(cart.length?"":"disabled")+'>Send order to staff</button><p class="muted" style="font-size:12px;margin-top:10px">Payment is made to staff when they serve you. Stock is updated when staff complete the order.</p></div>';
 host.querySelectorAll("[data-guest-plus]").forEach(b=>b.addEventListener("click",()=>{guestCart[b.dataset.guestPlus]=(guestCart[b.dataset.guestPlus]||0)+1;renderGuestMenu();}));
 host.querySelectorAll("[data-guest-minus]").forEach(b=>b.addEventListener("click",()=>{guestCart[b.dataset.guestMinus]=Math.max(0,(guestCart[b.dataset.guestMinus]||0)-1);renderGuestMenu();}));
 const submit=$("guestPlaceOrder");if(submit)submit.addEventListener("click",async()=>{submit.disabled=true;const items=guestMenu.filter(p=>(guestCart[p.product_id]||0)>0).map(p=>({product_id:p.product_id,quantity:guestCart[p.product_id]}));const r=await db.rpc("place_qr_order",{p_token:qrToken,p_items:items,p_customer_name:$("guestCustomerName").value.trim()||null,p_notes:$("guestOrderNotes").value.trim()||null});if(r.error){toast(r.error.message);submit.disabled=false;return;}host.innerHTML='<div class="panel" style="padding:24px;text-align:center"><div class="eyebrow">ORDER RECEIVED</div><h2>Thank you!</h2><p>Your order number</p><div style="font-size:26px;font-weight:800;margin:12px 0">'+esc(r.data?.[0]?.order_number||"")+'</div><p class="muted">Your order has been sent to the staff. Please pay when your order is served.</p><button class="button button-light" onclick="location.reload()">Place another order</button></div>';});
}



function renderReminders(c=$("sectionContent")){
 $("sectionTitle").textContent="Customer Reminders";
 $("sectionDescription").textContent="Follow up on upcoming appointments and unpaid customer balances using ready-to-send WhatsApp messages.";
 $("sectionAddBtn").classList.add("hidden");
 const now=new Date(),limit=new Date(now.getTime()+7*86400000);
 const upcoming=(data.bookings||[]).filter(b=>{const d=new Date(b.startsAt);return d>=now&&d<=limit&&!["cancelled","completed","no_show"].includes(b.status);}).sort((a,b)=>new Date(a.startsAt)-new Date(b.startsAt));
 const credits=(data.sales||[]).filter(s=>s.payment==="credit"&&s.customerId&&creditBalance(s)>0);
 const phoneLink=phone=>{let p=String(phone||"").replace(/\D/g,"");if(p.startsWith("0"))p="250"+p.slice(1);return p;};
 const wa=(phone,message)=>{const p=phoneLink(phone);return p?'https://wa.me/'+p+'?text='+encodeURIComponent(message):"";};
 const bookingRows=upcoming.map(b=>{
  const date=new Date(b.startsAt).toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  const msg="Hello "+b.name+", this is a reminder of your "+b.service+" booking on "+date+". Please contact us if you need to make any changes. Thank you.";
  const link=wa(b.phone,msg);
  return '<tr><td><strong>'+esc(b.name)+'</strong><div class="muted">'+esc(b.phone||"No phone number saved")+'</div></td><td>'+esc(b.service)+'</td><td>'+date+'</td><td>'+esc(b.status)+'</td><td>'+(link?'<a class="text-button" href="'+esc(link)+'" target="_blank" rel="noopener">Open WhatsApp</a>':'<span class="muted">Add phone number to booking</span>')+'</td></tr>';
 }).join("");
 const creditRows=credits.map(s=>{
  const customer=data.customers.find(x=>x.id===s.customerId);
  const name=customer?.name||"Customer",phone=customer?.phone||"";
  const balance=creditBalance(s);
  const msg="Hello "+name+", our records show an outstanding balance of "+money(balance)+" for sale "+s.ref+". Please contact us to arrange payment. Thank you.";
  const link=wa(phone,msg);
  return '<tr><td><strong>'+esc(name)+'</strong><div class="muted">'+esc(phone||"No phone number saved")+'</div></td><td>'+esc(s.ref)+'</td><td>'+money(balance)+'</td><td>'+dateText(s.date)+'</td><td>'+(link?'<a class="text-button" href="'+esc(link)+'" target="_blank" rel="noopener">Open WhatsApp</a>':'<span class="muted">Add customer phone number</span>')+'</td></tr>';
 }).join("");
 c.innerHTML='<div class="metric-grid"><article class="metric-card"><div class="metric-top">Appointments in next 7 days</div><div class="metric-value">'+upcoming.length+'</div><div class="metric-foot">Ready for customer reminders</div></article><article class="metric-card"><div class="metric-top">Unpaid credit sales</div><div class="metric-value">'+credits.length+'</div><div class="metric-foot">Customers to follow up</div></article></div><section style="margin-top:24px"><h3>Upcoming booking reminders</h3><p class="muted">Appointments scheduled within the next seven days.</p>'+(bookingRows?'<div class="table-scroll"><table><thead><tr><th>CUSTOMER</th><th>SERVICE</th><th>DATE & TIME</th><th>STATUS</th><th>MESSAGE</th></tr></thead><tbody>'+bookingRows+'</tbody></table></div>':'<div class="empty-box">No upcoming bookings need reminders right now.</div>')+'</section><section style="margin-top:28px"><h3>Customer balance follow-ups</h3><p class="muted">Outstanding credit balances. Review the amount before opening WhatsApp.</p>'+(creditRows?'<div class="table-scroll"><table><thead><tr><th>CUSTOMER</th><th>SALE</th><th>BALANCE DUE</th><th>SALE DATE</th><th>MESSAGE</th></tr></thead><tbody>'+creditRows+'</tbody></table></div>':'<div class="empty-box">No outstanding customer balances.</div>')+'</section><p class="muted" style="margin-top:16px">WhatsApp opens with a suggested message. You review and send it yourself; Smart Biz does not send messages automatically.</p>';
}

function renderBookings(c=$("sectionContent")){
 $("sectionTitle").textContent="Bookings & Reservations";
 $("sectionDescription").textContent="Create, schedule and manage customer appointments, room reservations and table bookings.";
 $("sectionAddBtn").classList.toggle("hidden",!["owner","manager","cashier","staff"].includes(activeRole));
 $("sectionAddBtn").textContent="＋ Add booking";
 const all=data.bookings||[];
 const upcoming=all.filter(b=>new Date(b.startsAt)>=new Date()&&!["cancelled","completed","no_show"].includes(b.status));
 const pending=all.filter(b=>b.status==="pending");
 const today=all.filter(b=>new Date(b.startsAt).toDateString()===new Date().toDateString()&&!["cancelled"].includes(b.status));
 const fmt=v=>new Date(v).toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
 const statusLabel={pending:"Pending",confirmed:"Confirmed",completed:"Completed",cancelled:"Cancelled",no_show:"No show"};
 const cards='<div class="metric-grid"><article class="metric-card"><div class="metric-top">Upcoming bookings</div><div class="metric-value">'+upcoming.length+'</div><div class="metric-foot">Future appointments and reservations</div></article><article class="metric-card"><div class="metric-top">Pending confirmation</div><div class="metric-value">'+pending.length+'</div><div class="metric-foot">Waiting for staff confirmation</div></article><article class="metric-card"><div class="metric-top">Scheduled today</div><div class="metric-value">'+today.length+'</div><div class="metric-foot">Bookings on today’s calendar</div></article></div>';
 const rows=all.map(b=>'<tr><td><strong>'+esc(b.ref)+'</strong></td><td>'+esc(b.name)+'</td><td>'+esc(b.service)+'</td><td>'+fmt(b.startsAt)+'</td><td>'+b.duration+' min</td><td>'+b.partySize+'</td><td>'+money(b.amount)+'</td><td><span class="status '+(b.status==="confirmed"||b.status==="completed"?"":"low")+'">'+esc(statusLabel[b.status]||b.status)+'</span></td><td>'+((["owner","manager","staff"].includes(activeRole)&&!["cancelled","completed","no_show"].includes(b.status))?'<select class="search-input" style="min-width:120px;padding:7px" data-booking-status="'+esc(b.id)+'"><option value="pending" '+(b.status==="pending"?"selected":"")+'>Pending</option><option value="confirmed" '+(b.status==="confirmed"?"selected":"")+'>Confirmed</option><option value="completed" '+(b.status==="completed"?"selected":"")+'>Completed</option><option value="cancelled">Cancelled</option><option value="no_show">No show</option></select><button class="text-button" data-booking-save="'+esc(b.id)+'">Save</button>':'—')+'</td></tr>').join("");
 c.innerHTML=cards+'<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:20px 0 10px"><div><h3 style="margin:0">All bookings</h3><p class="muted">Appointments, room reservations, table bookings and customer visits.</p></div><input class="search-input" id="bookingSearch" placeholder="Search customer, service or reference"></div>'+(rows?'<div class="table-scroll"><table><thead><tr><th>REFERENCE</th><th>CUSTOMER</th><th>SERVICE / RESOURCE</th><th>DATE & TIME</th><th>DURATION</th><th>PEOPLE</th><th>PRICE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty-box"><strong>No bookings yet</strong>Create an appointment or reservation to get started.</div>');
 const search=$("bookingSearch");if(search)search.addEventListener("input",()=>{const q=search.value.toLowerCase();c.querySelectorAll("tbody tr").forEach(tr=>tr.classList.toggle("hidden",!tr.textContent.toLowerCase().includes(q)));});
 c.querySelectorAll("[data-booking-save]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.bookingSave;const status=c.querySelector('[data-booking-status="'+id+'"]').value;b.disabled=true;const r=await db.from("bookings").update({status,updated_at:new Date().toISOString()}).eq("id",id).eq("business_id",activeBusiness.id);if(r.error){toast(r.error.message);b.disabled=false;return;}await loadData();toast("Booking status updated.");}));
}

function renderSection(){
 if(currentPage==="team"){renderTeam();return;}
 if(currentPage==="attendance"){renderAttendance();return;}
 if(currentPage==="bookings"){renderBookings();return;}
 if(currentPage==="reminders"){renderReminders();return;}
 if(currentPage==="qr"){renderQrPage();return;}
 const titles={sales:"Sales transactions",inventory:"Product inventory",customers:"Customer directory",expenses:"Expense records",reports:"Business summary",purchases:"Purchase history",suppliers:"Supplier directory",credit:"Customer credit and payments",bookings:"Bookings & Reservations",reminders:"Customer reminders",qr:"QR & Smart Access Centre"};
 const desc={sales:"Every sale recorded in this workspace.",inventory:"Manage products, prices and available stock.",customers:"Your saved customer directory.",expenses:"Track the costs of running your business.",reports:"Totals calculated from your saved business records.",team:"Invite employees and manage their workspace roles.",purchases:"Record supplier deliveries. Saved purchases automatically increase inventory.",suppliers:"Manage the businesses you buy products and supplies from.",credit:"Review unpaid credit sales, collect partial payments and see repayment history.",bookings:"Create and manage appointments, reservations and customer visits.",reminders:"Prepare WhatsApp messages for upcoming appointments and outstanding customer balances.",qr:"Manage reusable QR codes for your whole business, plus table ordering and live orders."};
 $("sectionTitle").textContent=titles[currentPage];$("sectionDescription").textContent=desc[currentPage];$("sectionAddBtn").classList.toggle("hidden",currentPage==="reports"||currentPage==="qr"&&!["owner","manager"].includes(activeRole));$("sectionAddBtn").textContent=currentPage==="purchases"?"＋ Record purchase":currentPage==="suppliers"?"＋ Add supplier":currentPage==="credit"?"＋ Record payment":currentPage==="qr"?"＋ Create QR code":"＋ Add new";
 const c=$("sectionContent");
 if(currentPage==="reports"){renderReports(c);return;}
 if(currentPage==="qr"){renderQrPage(c);return;}
 let heads=[],rows=[];
 if(currentPage==="inventory"){heads=["PRODUCT","CATEGORY","PRICE","STOCK STATUS","QUANTITY","ACTIONS"];rows=data.products.map(p=>[esc(p.name),esc(p.category),money(p.price),p.stock<=p.threshold?'<span class="status low">Low stock</span>':'<span class="status">In stock</span>',p.stock,'<button class="text-button" data-stock-adjust="'+esc(p.id)+'">Adjust stock</button>']);}
 if(currentPage==="sales"){heads=["REFERENCE","DATE","ITEM","PAYMENT","AMOUNT","RECEIPT"];rows=data.sales.map(s=>[esc(s.ref),dateText(s.date),esc(s.item),esc(s.payment),money(s.amount),'<button class="text-button" data-receipt="'+esc(s.id)+'">Print receipt</button>']);}
 if(currentPage==="customers"){heads=["NAME","PHONE","EMAIL"];rows=data.customers.map(x=>[esc(x.name),esc(x.phone),esc(x.email)]);}
 if(currentPage==="expenses"){heads=["DATE","CATEGORY","DESCRIPTION","AMOUNT"];rows=data.expenses.map(x=>[dateText(x.date),esc(x.category),esc(x.description),money(x.amount)]);}
 if(currentPage==="purchases"){heads=["REFERENCE","DATE","SUPPLIER","ITEMS RECEIVED","TOTAL"];rows=data.purchases.map(x=>[esc(x.ref),dateText(x.date),esc(x.supplier),esc(x.items),money(x.amount)]);}
 if(currentPage==="suppliers"){heads=["SUPPLIER","PHONE","EMAIL","ADDRESS"];rows=data.suppliers.map(x=>[esc(x.name),esc(x.phone),esc(x.email),esc(x.address)]);}
 if(currentPage==="credit"){renderCreditPage(c);return;}
 if(currentPage==="bookings"){renderBookings(c);return;}
 if(currentPage==="reminders"){renderReminders(c);return;}
 c.innerHTML='<div class="data-toolbar"><input class="search-input" id="tableSearch" placeholder="Search records..." /></div>'+(rows.length?'<div class="table-scroll"><table><thead><tr>'+heads.map(h=>"<th>"+h+"</th>").join("")+'</tr></thead><tbody>'+rows.map(r=>"<tr>"+r.map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("")+"</tbody></table></div>":'<div class="empty-box"><strong>No records yet</strong>Your saved records will appear here when you add them.</div>');
 c.querySelectorAll("[data-receipt]").forEach(b=>b.addEventListener("click",()=>printReceipt(b.dataset.receipt)));
 c.querySelectorAll("[data-stock-adjust]").forEach(b=>b.addEventListener("click",()=>{openModal("stock_adjustment");$("f_stock_product").value=b.dataset.stockAdjust;}));
 const search=$("tableSearch");if(search)search.addEventListener("input",()=>{const q=search.value.toLowerCase();c.querySelectorAll("tbody tr").forEach(tr=>tr.classList.toggle("hidden",!tr.textContent.toLowerCase().includes(q)));});
}
function renderSaleCart(){
 const host=$("saleCartLines");if(!host)return;
 if(!saleCart.length)host.innerHTML='<div class="empty-box">No items added yet.</div>';
 else host.innerHTML='<div class="table-scroll"><table><thead><tr><th>ITEM</th><th>QTY</th><th>UNIT PRICE</th><th>LINE TOTAL</th><th></th></tr></thead><tbody>'+saleCart.map((x,i)=>'<tr><td>'+esc(x.item_name)+'</td><td>'+x.quantity+'</td><td>'+money(x.unit_price)+'</td><td>'+money(x.quantity*x.unit_price)+'</td><td><button type="button" class="text-button" data-sale-remove="'+i+'">Remove</button></td></tr>').join('')+'</tbody></table></div>';
 host.querySelectorAll("[data-sale-remove]").forEach(b=>b.addEventListener("click",()=>{saleCart.splice(+b.dataset.saleRemove,1);renderSaleCart();}));
 const subtotal=saleCart.reduce((sum,x)=>sum+x.quantity*x.unit_price,0);const discount=+$("saleDiscount").value||0;
 $("saleTotals").textContent="Subtotal: "+money(subtotal)+" · Discount: "+money(discount)+" · Total: "+money(Math.max(0,subtotal-discount));
}
function openModal(type){
 activeForm=type;
 const specs={
 team_invite:{title:"Invite an employee",fields:[["email","Employee email address","email","name@example.com"],["role","Assign role","select",["manager","cashier","inventory","staff"]]]},
 qr_table:{title:"Add a QR ordering table",fields:[["table_name","Table name or number","text","e.g. Table 1 or Patio 2"]]},
 qr_asset:{title:"Create a QR code",fields:[["qr_type","QR code purpose","select",["payment","product","receipt","attendance","checkin","booking","business","wifi","promotion","custom"]],["label","QR code name","text","e.g. Pay with Mobile Money"],["content","Link or information to encode","text","Paste a URL, payment link or instructions"],["description","Description (optional)","text","Where and how this QR code will be used"]]},
 supplier:{title:"Add a supplier",fields:[["name","Supplier name","text","Company or person name"],["phone","Phone number","tel","+250..."],["email","Email (optional)","email","supplier@example.com"],["address","Address (optional)","text","Location"]]},
 customer_payment:{title:"Record a customer payment",fields:[["sale_id","Credit sale","select",data.sales.filter(s=>s.payment==="credit"&&s.customerId&&creditBalance(s)>0).map(s=>s.id)],["amount","Payment amount (RWF)","number","Amount received"],["payment_method","Payment method","select",["cash","mobile_money","bank_transfer","card","other"]],["reference","Transaction reference (optional)","text","Mobile money transaction ID"],["notes","Notes (optional)","text","Additional details"]]},
 purchase:{title:"Record a purchase",fields:[["supplier_id","Supplier","select",["",...data.suppliers.map(s=>s.id)]],["product_id","Product","select",data.products.map(p=>p.id)],["quantity","Quantity received","number","e.g. 10"],["unit_cost","Unit cost (RWF)","number","e.g. 1500"],["notes","Notes (optional)","text","Invoice or delivery note"]]},
 stock_adjustment:{title:"Adjust stock",fields:[["stock_product","Product","select",data.products.map(p=>p.id)],["movement_type","Movement type","select",["purchase","adjustment","return","damage"]],["quantity_change","Quantity change (+/- for adjustment)","number","e.g. 5"],["note","Note (optional)","text","e.g. New stock delivery"]]},
 sale:{title:"Record a sale",fields:[["product","Choose stock product (optional)","select",["",...data.products.map(p=>p.name)]],["item","Product / service name","text","e.g. Bottled water"],["quantity","Quantity","number","e.g. 1"],["amount","Total amount (RWF)","number","e.g. 500"],["payment","Payment method","select",["cash","mobile_money","bank_transfer","card","credit","other"]],["customer","Customer name (optional)","text","Customer name"]]},
 product:{title:"Add a product",fields:[["name","Product name","text","e.g. Sugar"],["category","Category","text","e.g. Groceries"],["price","Selling price (RWF)","number","e.g. 2000"],["cost","Purchase price (RWF)","number","e.g. 1500"],["stock","Opening quantity","number","e.g. 20"],["threshold","Low stock alert quantity","number","e.g. 5"]]},
 customer:{title:"Add a customer",fields:[["name","Customer name","text","Full name"],["phone","Phone number","tel","+250..."],["email","Email (optional)","email","name@example.com"]]},
 expense:{title:"Record an expense",fields:[["category","Category","text","e.g. Transport"],["description","Description","text","What was it for?"],["amount","Amount (RWF)","number","e.g. 5000"]]},
 booking:{title:"Create a booking",fields:[["customer_name","Customer name","text","Full name"],["customer_phone","Phone number","tel","+250..."],["customer_email","Email (optional)","email","name@example.com"],["service_name","Service / room / table","text","e.g. Haircut, Room 2, Table 5"],["starts_at","Date and time","datetime-local",""],["duration_minutes","Duration (minutes)","number","60"],["party_size","Number of people","number","1"],["amount","Total price (RWF)","number","0"],["deposit","Deposit received (RWF)","number","0"],["notes","Notes (optional)","text","Special requests or details"]]}
 };
 const spec=specs[type];$("modalTitle").textContent=spec.title;
 $("formFields").innerHTML=spec.fields.map(f=>'<div class="field '+(f[0]==="description"?"full":"")+'"><label for="f_'+f[0]+'">'+f[1]+'</label>'+(f[2]==="select"?'<select id="f_'+f[0]+'" name="'+f[0]+'">'+f[3].map(o=>'<option value="'+esc(o)+'">'+optionLabel(f[0],o)+"</option>").join("")+'</select>':'<input id="f_'+f[0]+'" name="'+f[0]+'" type="'+f[2]+'" placeholder="'+f[3]+'" '+(f[2]==="number"?(f[0]==="quantity_change"?'min="-1000000" step="0.001"':'min="0" step="0.001"'):"")+' '+(["customer","customer_phone","customer_email","email","phone","address","notes","reference"].includes(f[0])?"":"required")+' />')+'</div>').join("");
 if(type==="qr_asset"){
  $("formFields").innerHTML='<div class="field"><label for="f_qr_type">QR code purpose</label><select id="f_qr_type" name="qr_type"><option value="payment">Payment</option><option value="product">Product information</option><option value="receipt">Receipt / Invoice</option><option value="attendance">Staff attendance</option><option value="checkin">Customer check-in</option><option value="booking">Bookings / Reservations</option><option value="business">Business profile</option><option value="wifi">Guest Wi-Fi</option><option value="promotion">Promotion / Loyalty</option><option value="custom">Custom link or text</option></select></div><div class="field"><label for="f_label">QR code name</label><input id="f_label" name="label" required maxlength="120" placeholder="e.g. Pay with Mobile Money"></div><div class="field full"><label for="f_content">Link or information to encode</label><textarea id="f_content" name="content" rows="4" required maxlength="4000" placeholder="Paste a website URL, payment link, Wi-Fi payload or instructions"></textarea><small class="muted">For payment QR codes, use a payment provider link or clear payment instructions. This does not itself process a payment.</small></div><div class="field full"><label for="f_description">Description (optional)</label><input id="f_description" name="description" maxlength="250" placeholder="Where this QR code will be displayed"></div>';
 }
 if(type==="sale"){
  saleCart=[];
  $("formFields").innerHTML='<div class="field full"><label for="saleProduct">Choose a stock product (optional)</label><select id="saleProduct"><option value="">Custom item / service</option>'+data.products.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+money(p.price)+' · Stock: '+p.stock+'</option>').join("")+'</select></div><div class="field"><label for="saleCustomName">Custom item name</label><input id="saleCustomName" type="text" placeholder="e.g. Delivery service"></div><div class="field"><label for="saleQty">Quantity</label><input id="saleQty" type="number" min="0.001" step="0.001" value="1"></div><div class="field"><label for="saleUnitPrice">Unit price (RWF)</label><input id="saleUnitPrice" type="number" min="0" step="1" placeholder="e.g. 5000"></div><div class="field full"><button type="button" class="button button-light" id="saleAddItem">Add item to sale</button></div><div class="field full" id="saleCartLines"><div class="empty-box">No items added yet.</div></div><div class="field"><label for="saleDiscount">Discount (RWF)</label><input id="saleDiscount" type="number" min="0" step="1" value="0"></div><div class="field"><label for="salePayment">Payment method</label><select id="salePayment"><option value="cash">Cash</option><option value="mobile_money">Mobile Money</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="credit">Credit</option><option value="other">Other</option></select></div><div class="field full"><label for="saleCustomer">Customer name (optional)</label><input id="saleCustomer" type="text" placeholder="Customer name"></div><div class="field full"><div id="saleTotals" class="sale-totals">Subtotal: RWF 0 · Discount: RWF 0 · Total: RWF 0</div></div>';
  $("saleProduct").addEventListener("change",()=>{const p=data.products.find(x=>x.id===$("saleProduct").value);if(p){$("saleCustomName").value=p.name;$("saleUnitPrice").value=p.price;}else{$("saleCustomName").value="";$("saleUnitPrice").value="";}});
  $("saleAddItem").addEventListener("click",()=>{
   const product=data.products.find(p=>p.id===$("saleProduct").value)||null;
   const name=product?.name||$("saleCustomName").value.trim();const quantity=+$("saleQty").value;const unit_price=+$("saleUnitPrice").value;
   if(!name||quantity<=0||unit_price<0||!Number.isFinite(unit_price)){toast("Enter an item name, quantity and valid unit price.");return;}
   const already=saleCart.filter(x=>product&&x.product_id===product.id).reduce((n,x)=>n+x.quantity,0);
   if(product&&already+quantity>product.stock){toast("Not enough stock available for "+product.name+".");return;}
   const prior=product?saleCart.find(x=>x.product_id===product.id):null;
   if(prior)prior.quantity+=quantity;else saleCart.push({product_id:product?.id||null,item_name:name,quantity,unit_price});
   $("saleQty").value="1";renderSaleCart();
  });
  $("saleDiscount").addEventListener("input",renderSaleCart);
  renderSaleCart();
 }if(type==="customer")$("f_email").required=false;
 $("modalBackdrop").classList.remove("hidden");
}
async function renderTeam(){
 $("sectionTitle").textContent="Team members";
 $("sectionDescription").textContent="Only the business owner can invite, change roles or remove employees.";
 $("sectionAddBtn").classList.toggle("hidden",activeRole!=="owner");
 const c=$("sectionContent");
 if(activeRole!=="owner"){c.innerHTML='<div class="empty-box"><strong>Owner access required</strong>Ask your business owner to manage team members.</div>';return;}
 c.innerHTML='<div class="empty-box">Loading team members…</div>';
 try{
  const r=await db.functions.invoke("manage-team",{body:{action:"list",business_id:activeBusiness.id}});
  if(r.error)throw r.error;
  teamMembers=r.data.members||[];
  if(!teamMembers.length){c.innerHTML='<div class="empty-box"><strong>No team members yet</strong>Invite your first employee to get started.</div>';return;}
  const roleLabel={owner:"Owner",manager:"Manager",cashier:"Cashier",inventory:"Inventory Manager",staff:"Staff"};
  c.innerHTML='<div class="table-scroll"><table><thead><tr><th>EMAIL</th><th>ROLE</th><th>JOINED</th><th>ACTIONS</th></tr></thead><tbody>'+teamMembers.map(m=>'<tr><td>'+esc(m.email)+'</td><td>'+(m.role==="owner"?'<span class="status">Owner</span>':'<select class="search-input" style="min-width:145px;padding:7px" data-team-role="'+esc(m.id)+'"><option value="manager" '+(m.role==="manager"?"selected":"")+'>Manager</option><option value="cashier" '+(m.role==="cashier"?"selected":"")+'>Cashier</option><option value="inventory" '+(m.role==="inventory"?"selected":"")+'>Inventory Manager</option><option value="staff" '+(m.role==="staff"?"selected":"")+'>Staff</option></select>')+'</td><td>'+dateText(m.created_at)+'</td><td>'+(m.role==="owner"?'—':'<button class="text-button" data-team-update="'+esc(m.id)+'">Save role</button> <button class="text-button" style="color:#c45b55" data-team-remove="'+esc(m.id)+'">Remove</button>')+'</td></tr>').join("")+'</tbody></table></div>';
  c.querySelectorAll("[data-team-update]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.teamUpdate;const role=c.querySelector('[data-team-role="'+id+'"]').value;await teamAction({action:"update_role",member_id:id,role},"Employee role updated.");}));
  c.querySelectorAll("[data-team-remove]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.teamRemove;const member=teamMembers.find(x=>x.id===id);if(!confirm("Remove "+member.email+" from this business? Their login account will not be deleted."))return;await teamAction({action:"remove",member_id:id},"Employee removed from this business.");}));
 }catch(err){c.innerHTML='<div class="empty-box"><strong>Could not load the team</strong>'+esc(err.message||"Please try again.")+'</div>';}
}
async function teamAction(payload,successMessage){
 try{
  const r=await db.functions.invoke("manage-team",{body:{business_id:activeBusiness.id,...payload}});
  if(r.error)throw r.error;
  if(r.data?.error)throw new Error(r.data.error);
  toast(r.data?.message||successMessage);await renderTeam();
 }catch(err){toast(err.message||"Team action failed.");}
}
async function saveEntry(e){
 e.preventDefault();const v=Object.fromEntries(new FormData(e.target).entries()),bid=activeBusiness.id;
 try{
  if(activeForm==="booking"){
   const start=new Date(v.starts_at);
   if(!v.customer_name.trim()||!v.service_name.trim()||!v.starts_at||Number.isNaN(start.getTime()))throw new Error("Enter the customer, service and a valid booking date and time.");
   if(start.getTime()<Date.now()-60000)throw new Error("Booking time must be in the future.");
   const amount=Number(v.amount||0),deposit=Number(v.deposit||0);
   if(amount<0||deposit<0||deposit>amount)throw new Error("Deposit must be between zero and the total price.");
   const duration=Number(v.duration_minutes||60),partySize=Number(v.party_size||1);
   if(!Number.isInteger(duration)||duration<5||duration>1440)throw new Error("Duration must be between 5 minutes and 24 hours.");
   if(!Number.isInteger(partySize)||partySize<1||partySize>500)throw new Error("Number of people must be between 1 and 500.");
   const ref="BK-"+Date.now().toString(36).toUpperCase();
   const r=await db.from("bookings").insert({business_id:bid,booking_reference:ref,customer_name:v.customer_name.trim(),customer_phone:v.customer_phone||null,customer_email:v.customer_email||null,service_name:v.service_name.trim(),starts_at:start.toISOString(),duration_minutes:duration,party_size:partySize,amount,deposit,notes:v.notes||null,created_by:sessionUser.id});
   if(r.error)throw r.error;
  }else if(activeForm==="qr_table"){
   const r=await db.rpc("create_qr_table",{p_business_id:bid,p_table_name:v.table_name.trim()});if(r.error)throw r.error;
  }else if(activeForm==="qr_asset"){
   if(!["owner","manager"].includes(activeRole))throw new Error("Only owners and managers can create QR codes.");
   if(!v.content.trim())throw new Error("Enter a link or information for this QR code.");
   const r=await db.from("qr_assets").insert({business_id:bid,qr_type:v.qr_type,label:v.label.trim(),content:v.content.trim(),description:v.description||null,created_by:sessionUser.id});if(r.error)throw r.error;
  }else if(activeForm==="team_invite"){
   const r=await db.functions.invoke("manage-team",{body:{action:"invite",business_id:activeBusiness.id,email:v.email,role:v.role}});
   if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);
   $("modalBackdrop").classList.add("hidden");await renderTeam();toast(r.data?.message||"Employee invitation processed.");return;
  }else if(activeForm==="product"){
   const r=await db.from("products").insert({business_id:bid,name:v.name.trim(),category:v.category||null,selling_price:+v.price,purchase_price:+(v.cost||0),stock_quantity:+v.stock,low_stock_threshold:+(v.threshold||5)});if(r.error)throw r.error;
  }else if(activeForm==="supplier"){
   const r=await db.from("suppliers").insert({business_id:bid,name:v.name.trim(),phone:v.phone||null,email:v.email||null,address:v.address||null});if(r.error)throw r.error;
  }else if(activeForm==="purchase"){
   if(!v.product_id||+v.quantity<=0||+v.unit_cost<0)throw new Error("Choose a product and enter a valid quantity and unit cost.");
   const r=await db.rpc("record_purchase",{p_business_id:bid,p_supplier_id:v.supplier_id||null,p_items:[{product_id:v.product_id,quantity:+v.quantity,unit_cost:+v.unit_cost}],p_notes:v.notes||null});if(r.error)throw r.error;
  }else if(activeForm==="stock_adjustment"){
   const r=await db.rpc("adjust_stock",{p_business_id:bid,p_product_id:v.stock_product,p_movement_type:v.movement_type,p_quantity_change:+v.quantity_change,p_note:v.note||null});if(r.error)throw r.error;
  }else if(activeForm==="customer_payment"){
   const sale=data.sales.find(s=>s.id===v.sale_id);if(!sale)throw new Error("Choose an outstanding credit sale.");
   const amount=+v.amount;if(amount<=0||amount>creditBalance(sale))throw new Error("Payment must be greater than zero and cannot exceed the outstanding balance.");
   const r=await db.rpc("record_customer_payment",{p_business_id:bid,p_sale_id:v.sale_id,p_amount:amount,p_payment_method:v.payment_method,p_reference:v.reference||null,p_notes:v.notes||null});if(r.error)throw r.error;
  }else if(activeForm==="customer"){
   const r=await db.from("customers").insert({business_id:bid,name:v.name.trim(),phone:v.phone||null,email:v.email||null});if(r.error)throw r.error;
  }else if(activeForm==="expense"){
   const r=await db.from("expenses").insert({business_id:bid,title:v.description.trim(),category:v.category||null,amount:+v.amount,recorded_by:sessionUser.id});if(r.error)throw r.error;
  }else if(activeForm==="sale"){
   if(!saleCart.length)throw new Error("Add at least one item to the sale.");
   const subtotal=saleCart.reduce((sum,x)=>sum+x.quantity*x.unit_price,0);const discount=+$("saleDiscount").value||0;
   if(discount<0||discount>subtotal)throw new Error("Discount cannot exceed the sale subtotal.");
   if($("salePayment").value==="credit"&&!$("saleCustomer").value.trim())throw new Error("Enter the customer name for a credit sale.");
   const customerName=$("saleCustomer").value.trim();const existing=customerName?data.customers.find(c=>c.name.toLowerCase()===customerName.toLowerCase()):null;
   const sr=await db.rpc("record_sale_cart",{p_business_id:bid,p_items:saleCart,p_payment_method:$("salePayment").value,p_discount:discount,p_customer_id:existing?.id||null,p_customer_name:existing?null:(customerName||null)});
   if(sr.error)throw sr.error;
   saleCart=[];
  }
  $("modalBackdrop").classList.add("hidden");await loadData();toast("Saved to your online business records.");
 }catch(err){toast(err.message||"Could not save this record.");console.error(err);}
}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));
$("newSaleBtn").addEventListener("click",()=>openModal("sale"));
$("sectionAddBtn").addEventListener("click",()=>openModal(({inventory:"product",customers:"customer",expenses:"expense",sales:"sale",team:"team_invite",purchases:"purchase",suppliers:"supplier",credit:"customer_payment",bookings:"booking",qr:"qr_asset"})[currentPage]));
$("closeModal").addEventListener("click",()=>$("modalBackdrop").classList.add("hidden"));
$("cancelModal").addEventListener("click",()=>$("modalBackdrop").classList.add("hidden"));
$("modalBackdrop").addEventListener("click",e=>{if(e.target===$("modalBackdrop"))$("modalBackdrop").classList.add("hidden");});
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("entryForm").addEventListener("submit",saveEntry);
$("authToggle").addEventListener("click",()=>authModeSet(authMode==="signin"?"signup":"signin"));
$("forgotPasswordBtn").addEventListener("click",()=>authModeSet("forgot"));
async function getPasswordRecoverySession(){
 let session=recoverySession;
 const current=await db.auth.getSession();
 if(current.error)throw current.error;
 if(current.data.session)session=current.data.session;
 const params=new URLSearchParams(window.location.search);
 const tokenHash=params.get("token_hash");
 if(!session&&tokenHash){
  const verified=await db.auth.verifyOtp({token_hash:tokenHash,type:"recovery"});
  if(verified.error)throw verified.error;
  session=verified.data.session||null;
 }
 if(!session){
  const hash=new URLSearchParams(window.location.hash.replace(/^#/,""));
  const accessToken=hash.get("access_token"),refreshToken=hash.get("refresh_token");
  if(accessToken&&refreshToken){
   const restored=await db.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
   if(restored.error)throw restored.error;
   session=restored.data.session||null;
  }
 }
 if(!session){
  const code=params.get("code");
  if(code){
   const exchanged=await db.auth.exchangeCodeForSession(code);
   if(exchanged.error)throw exchanged.error;
   session=exchanged.data.session||null;
  }
 }
 if(!session?.access_token||!session?.refresh_token)throw new Error("The reset link did not provide a valid recovery session. Request a new reset email and open its link in this same browser.");
 const restored=await db.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
 if(restored.error)throw restored.error;
 const verifiedUser=await db.auth.getUser();
 if(verifiedUser.error)throw verifiedUser.error;
 if(!verifiedUser.data.user)throw new Error("Your recovery session could not be verified. Please request a fresh reset link.");
 recoverySession=restored.data.session||session;
 return recoverySession;
}
$("authForm").addEventListener("submit",async e=>{
 e.preventDefault();const btn=$("authSubmit");btn.disabled=true;msg("authMessage","Please wait…",true);
 try{
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  if(authMode==="forgot"){
   if(!email)throw new Error("Enter your account email address.");
   const r=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname+"?auth=recovery"});
   if(r.error)throw r.error;
   msg("authMessage","If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.",true);
  }else if(authMode==="recovery"){
   if(password.length<6)throw new Error("Your new password must be at least 6 characters.");
   if(password!==$("authPasswordConfirm").value)throw new Error("The passwords do not match.");
   const recovery=await getPasswordRecoverySession();if(!recovery?.user)throw new Error("The reset session is missing. Please request a fresh reset link.");
   const r=await db.auth.updateUser({password});if(r.error)throw r.error;
   await db.auth.signOut();
   authModeSet("signin");$("authPassword").value="";
   msg("authMessage","Your password has been changed. You can now sign in with your new password.",true);
  }else if(authMode==="signup"){
   const accountType=$("accountType").value;
   if(accountType==="employee")throw new Error("Employee accounts are created through a business invitation. Ask the business owner to invite your email, then open the invitation link to join the correct workspace.");
   if(accountType==="customer")throw new Error("Customer accounts are coming soon. Customers can already place orders through a business Smart Biz link without creating an account.");
   const r=await db.auth.signUp({email,password});if(r.error)throw r.error;if(r.data.session)await startWorkspace(r.data.user);else msg("authMessage","Account created. Check your email to confirm it, then sign in.",true);
  }else{
   const r=await db.auth.signInWithPassword({email,password});if(r.error)throw r.error;await startWorkspace(r.data.user);
  }
 }catch(err){const detail=String(err.message||"");msg("authMessage",/rate.?limit|over_email_send_rate_limit/i.test(detail)?"Smart Biz has temporarily reached its email sending limit. Please wait before requesting another email. Repeated attempts will not speed it up.":detail||"The request could not be completed.");}finally{btn.disabled=false;}
});
$("businessForm").addEventListener("submit",async e=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;msg("setupMessage","Creating your workspace…",true);
 try{
  const auth=await db.auth.getUser();
  if(auth.error)throw auth.error;
  if(!auth.data.user)throw new Error("Your sign-in session has expired. Please sign in again.");
  sessionUser=auth.data.user;
  const industry=$("businessType").value;
  if(!industry)throw new Error("Choose the type of business so Smart Biz can prepare the right workspace.");
  const activities=[...document.querySelectorAll('input[name="business_activity"]:checked')].map(x=>x.value);
  const modules=modulesForIndustry(industry,activities);
  const r=await db.rpc("create_business_workspace",{p_name:$("businessName").value.trim(),p_business_type:industry,p_phone:$("businessPhone").value.trim()||null,p_address:$("businessAddress").value.trim()||null});
  if(r.error)throw r.error;
  const created=await db.from("businesses").select("id").eq("owner_user_id",auth.data.user.id).order("created_at",{ascending:false}).limit(1).single();
  if(created.error)throw created.error;
  const configResult=await db.from("businesses").update({industry_template:industry,business_activities:activities,enabled_modules:modules,automation_level:$("automationLevel").value,onboarding_completed:true}).eq("id",created.data.id);
  if(configResult.error)throw configResult.error;
  await startWorkspace(auth.data.user);
  toast("Your business workspace is ready.");
 }catch(err){msg("setupMessage",err.message);}finally{btn.disabled=false;}
});
$("setupSignOut").addEventListener("click",async()=>{await db.auth.signOut();showAuth();});
$("signOutBtn").addEventListener("click",async()=>{await db.auth.signOut();data={products:[],sales:[],customers:[],expenses:[],suppliers:[],purchases:[],customerPayments:[]};showAuth();});
$("exportBtn").addEventListener("click",()=>{
 const rows=[["Type","Date","Description","Amount (RWF)"]];
 data.sales.forEach(s=>rows.push(["Sale",s.date,s.item,s.amount]));data.expenses.forEach(x=>rows.push(["Expense",x.date,x.description,x.amount]));
 const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"})),a=document.createElement("a");a.href=url;a.download="smart-biz-records.csv";a.click();URL.revokeObjectURL(url);
});
db.auth.onAuthStateChange((event,session)=>{if(hasRecoveryRedirect()||event==="PASSWORD_RECOVERY"){recoverySession=session||recoverySession;showAuth();if(authMode!=="recovery")authModeSet("recovery");return;}if(session?.user){if(authMode==="recovery")return;setTimeout(()=>startWorkspace(session.user).catch(e=>msg("authMessage",e.message)),0);}else{sessionUser=null;activeBusiness=null;showAuth();}});
(async()=>{if(publicStoreSlug){authModeSet("signin");await startPublicStoreGuest();return;}if(qrAssetToken){authModeSet("signin");await startQrAssetGuest();return;}if(qrToken){authModeSet("signin");await startQrGuest();return;}if(hasRecoveryRedirect()){showAuth();authModeSet("recovery");const r=await db.auth.getSession();if(!r.error)recoverySession=r.data.session||recoverySession;return;}authModeSet("signin");const r=await db.auth.getSession();if(r.error){msg("authMessage",r.error.message);return;}if(r.data.session){try{await startWorkspace(r.data.session.user);}catch(e){showAuth();msg("authMessage",e.message||"Could not load workspace.");}}else showAuth();})();

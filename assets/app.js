/* Luxor P&C Hub — shell web. Projetos usa Supabase; demais abas migram por etapas. */
'use strict';

const C = {
  orange:'#FFA400', orangeDeep:'#E08E00', teal:'#2E97A6', tealDeep:'#1D6E79',
  ink:'#EAF4F4', ink2:'#A7C3C5', ink3:'#6E8C90', pos:'#46B678', neg:'#E5674E',
  warn:'#F2C14E', line:'rgba(255,255,255,.10)'
};
const fmt = {
  pct:v=>v==null?'—':(v>=0?'+':'')+v.toFixed(2).replace('.',',')+'%',
  num:(v,d=4)=>v==null?'—':v.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}),
  mi:v=>(v/1e6).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' Mi',
  rs:v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),
  br:d=>{const[y,m,dd]=d.split('-');return dd+'/'+m+'/'+y;},
  mesano:d=>{const[y,m]=d.split('-');return ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][+m-1]+'/'+y.slice(2);}
};
const cls = v => v==null?'':v>=0?'pos':'neg';

/* ---- ECharts base ---- */
function baseOpt(){return {
  backgroundColor:'transparent',
  textStyle:{fontFamily:'Fakt Pro, system-ui, sans-serif',color:C.ink2},
  grid:{left:64,right:24,top:34,bottom:64},
  tooltip:{trigger:'axis',backgroundColor:'#0b1f24',borderColor:C.line,textStyle:{color:C.ink},
    axisPointer:{lineStyle:{color:C.ink3}}},
  legend:{textStyle:{color:C.ink2},top:2,icon:'roundRect',itemWidth:12,itemHeight:12},
};}
const axis = extra => Object.assign({axisLine:{lineStyle:{color:C.line}},axisLabel:{color:C.ink3},
  splitLine:{lineStyle:{color:C.line}},axisTick:{show:false}},extra||{});
function zoom(){return [
  {type:'slider',height:22,bottom:16,borderColor:C.line,fillerColor:'rgba(255,164,0,.14)',
   handleStyle:{color:C.orange},moveHandleStyle:{color:C.orange},
   dataBackground:{lineStyle:{color:C.ink3},areaStyle:{color:'rgba(167,195,197,.15)'}},
   selectedDataBackground:{lineStyle:{color:C.orange},areaStyle:{color:'rgba(255,164,0,.25)'}},
   textStyle:{color:C.ink3},labelFormatter:''},
];}
const charts=[];
function mkChart(el,opt){const c=echarts.init(el,null,{renderer:'canvas'});c.setOption(opt);charts.push(c);return c;}
/* Legenda no cabeçalho do cartão, à direita do título, e não dentro do gráfico: lá ela
   ocupava uma faixa própria no topo e caía em cima dos rótulos das barras. Clicar liga e
   desliga a série, como a legenda do ECharts (que segue na opção, escondida, guardando
   o que está selecionado). */
function legendaNoCabecalho(el,chart,itens){
  el.innerHTML=itens.map(([nome,cor])=>
    `<button type="button" class="leg-item" data-serie="${nome}"><i style="background:${cor}"></i>${nome}</button>`).join('');
  el.onclick=ev=>{const b=ev.target.closest('.leg-item'); if(!b)return;
    chart.dispatchAction({type:'legendToggleSelect',name:b.dataset.serie}); b.classList.toggle('off');};
}
// rótulo do lado de fora da barra: em cima da positiva, embaixo da negativa (no "top"
// da negativa ele cai na linha do zero, colado no da barra vizinha)
const rotuloFora=vs=>vs.map(v=>({value:v,label:{position:v<0?'bottom':'top'}}));
window.addEventListener('resize',()=>charts.forEach(c=>c.resize()));
function clearCharts(){while(charts.length)charts.pop().dispose();}

/* ---- rotas ---- */
const ICON = {
  home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', ind:'M3 3v18h18M7 15l3-4 3 3 5-7',
  dre:'M4 20V10M10 20V4M16 20v-7M22 20H2', fluxo:'M3 12h18M3 6h18M3 18h12',
  part:'M12 2a10 10 0 100 20 10 10 0 000-20zM12 12l7-4', plantel:'M4 20V8l8-5 8 5v12M9 20v-6h6v6',
  inad:'M12 3l9 4v6c0 5-4 8-9 9-5-1-9-4-9-9V7z M12 8v4M12 15h.01', proj:'M9 11l3 3 8-8M20 12v7H4V5h11',
  vendas:'M3 10.5V4h6.5L21 15.5 14.5 22 3 10.5z M7 7h.01',
  // Saldo Bancário e Controle de Pagamentos nasceram os dois com `proj`, o ícone de
  // checklist — ficavam idênticos no menu, e ler o rótulo era a única forma de
  // distinguir. Cifrão para o que se paga, moeda para o que se tem em caixa.
  pagamentos:'M12 1.6v20.8M17 5.5H9.8a3.4 3.4 0 000 6.8h4.4a3.4 3.4 0 010 6.8H6.5',
  moeda:'M12 21.5a9.5 9.5 0 110-19 9.5 9.5 0 010 19zM12 6.8v10.4'
        + 'M14.6 9.6h-3.4a2 2 0 000 4h1.6a2 2 0 010 4H9.2',
  // Tarituba é um imóvel: prédio, e não `fluxo` — esse já é o Fluxo de Caixa do grupo,
  // e dois ícones iguais no menu é o problema que o comentário acima já resolveu uma vez.
  imovel:'M4 21V5l8-3v19M12 21V9l8 3v9M2 21h20M7 8h2M7 12h2M7 16h2M15 14h2M15 18h2',
  // Shiva é a operação agro: broto, e não `imovel` nem `fluxo` (mesma regra de cima)
  agro:'M12 21v-9M12 12c0-4.4 3.1-7.5 8-7.5 0 4.9-3.1 8-8 7.5zM12 14.5c0-3.6-2.6-6-6.5-6 0 3.9 2.6 6.4 6.5 6zM8 21h8',
  // Passivo Hoteleiro: cama de hotel, pela mesma regra (nem `imovel` nem `agro`)
  hotel:'M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9',
  // FPG (Fazenda Pao Grande): celeiro, pela mesma regra (nem `imovel`, nem `agro`, nem `hotel`)
  celeiro:'M3 21V10l9-6 9 6v11M2 21h20M9 21v-6h6v6M9 11h6',
  // Condomínio HPG (o Haras): ferradura, pela mesma regra (nem `celeiro`, que é a fazenda)
  ferradura:'M6 3v8a6 6 0 0 0 12 0V3M4.5 3h3M16.5 3h3',
  // Family Office: duas pessoas, pela mesma regra (nem `board`, que tem a mesa)
  familia:'M5 8a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0M14 8a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0'
          + 'M2.5 19c0-3 2-5 5-5s5 2 5 5M11.5 19c0-3 2-5 5-5s5 2 5 5',
  // três colunas de cards de alturas diferentes: o board, e não o checklist de `proj`
  kanban:'M4 4h4.5v16H4zM9.75 4h4.5v10h-4.5zM15.5 4H20v13h-4.5z',
  // cadeado: a aba de Senhas
  senhas:'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 017 0V11M12 15v2',
  // organograma: uma caixa no topo ligada a duas embaixo
  org:'M9 2.5h6v5H9zM12 7.5v4M5.5 11.5h13M5.5 11.5v4M18.5 11.5v4M2.5 15.5h6v5h-6zM15.5 15.5h6v5h-6z',
  // tela de projeção com um gráfico (Comitê FO) e mesa com cadeiras (Board): dois
  // decks, dois ícones — o menu não pode ter duas entradas iguais
  deck:'M3 4h18M4 4v11h16V4M12 15v3M8 21l4-3 4 3M7.5 12l3-3 2 2 4-4',
  board:'M3 9h18v4H3zM6 13v6M18 13v6M8 5.5a2 2 0 104 0 2 2 0 00-4 0M12 5.5a2 2 0 104 0 2 2 0 00-4 0',
  // envelope: a carta aos cotistas
  carta:'M3 6h18v12H3zM3 6l9 7 9-7',
  // livro aberto: os manuais de processo
  manual:'M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14',
  // recibo com a borda serrilhada: as notas de débito
  recibo:'M6 2.5h12v19l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 7.5h6M9 11h6M9 14.5h4',
  // cruz de saúde dentro do escudo: os descontos do plano de saúde
  saude:'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM12 9v6M9 12h6',
  /* Ícones dos SETORES (as pastas do menu, na tela de setores do Início). Nenhum repete
     o de uma aba: o setor não pode parecer um painel. */
  // balança: orçado de um lado, realizado do outro
  s_orcado:'M12 3.5v17M8 20.5h8M4.5 7h15M7 7l-3 7h6zM17 7l-3 7h6z',
  // seta que entra e seta que sai: o caixa
  s_fluxos:'M7.5 20V4M4 7.5L7.5 4 11 7.5M16.5 4v16M13 16.5l3.5 3.5 3.5-3.5',
  // prancheta com o check: o que se confere no mês
  s_controles:'M9 3.5h6v3H9zM7 5H5v15.5h14V5h-2M8.5 13.5l2.5 2.5 4.5-4.5',
  // tela com o "play": o que se apresenta
  s_apresentacoes:'M3 4h18v12H3zM12 16v4M8 20h8M10 7.5v5l4.2-2.5z',
  // quatro quadros: o que o time toca
  s_tarefas:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  // estante com um livro inclinado: os manuais
  s_manuais:'M4 4h4v16H4zM10 4h4v16h-4zM15.6 5.3l3.4-.9 3.6 14.7-3.4.9z'
};
const ROUTES = [
  {id:'', title:'Início', sub:'Hub de Planejamento & Controle', icon:'home', render:renderHome},
  {id:'indicadores', title:'Indicadores Financeiros', sub:'Cotações e variações por índice', icon:'ind', render:renderIndicadores},
  {id:'fluxo', title:'Fluxo de Caixa — Orçado × Realizado', sub:'Comparativo orçado vs realizado por fluxo de caixa', icon:'fluxo', render:renderFluxo},
  {id:'dre', title:'DRE — Orçado × Realizado', sub:'Comparativo orçado vs realizado', icon:'dre', render:renderDRE},
  {id:'inadimplencia', title:'Controle de Inadimplência', sub:'', icon:'inad', render:renderInad},
  {id:'vendas', title:'Controle de Vendas HPG', sub:'Venda × valor no plantel — Haras Pao Grande', icon:'vendas', render:renderVendas},
  {id:'projetos', title:'Projetos', sub:'Controle de projetos de automação/BI', icon:'proj', render:renderProjetos},
  {id:'saldo_bancario', title:'Saldo Bancário', sub:'Projeção de caixa da semana — Grupo Luxor', icon:'moeda', render:renderSaldoBancario},
  {id:'controle_pagamentos', title:'Controle de Pagamentos', sub:'Fornecedores fixos do mês e o que já foi pago', icon:'pagamentos', render:renderControlePagamentos},
  {id:'notas_debito', title:'Notas de Débito', sub:'Notas do mês: conferir o PDF e enviar os e-mails', icon:'recibo', render:renderNotasDebito},
  {id:'descontos_sulamerica', title:'Descontos SulAmérica', sub:'Tabela de descontos do plano de saúde: conferir e enviar o e-mail', icon:'saude', render:renderDescontosSulamerica},
  {id:'tarituba', title:'Fluxo de Caixa — Tarituba', sub:'Orçado × realizado do imóvel, mês a mês', icon:'imovel', render:renderTarituba},
  {id:'shiva', title:'Fluxo de Caixa — Shiva', sub:'Orçado × realizado da operação agro, mês a mês', icon:'agro', render:renderShiva},
  {id:'passivo', title:'Fluxo de Caixa — Passivo Hoteleiro', sub:'Orçado × realizado do passivo hoteleiro, mês a mês', icon:'hotel', render:renderPassivo},
  {id:'fpg', title:'Fluxo de Caixa — FPG', sub:'Orçado × realizado da Fazenda Pao Grande, mês a mês', icon:'celeiro', render:renderFpg},
  {id:'hpg', title:'Fluxo de Caixa — Condomínio HPG', sub:'Orçado × realizado do Haras, mês a mês', icon:'ferradura', render:renderHpg},
  {id:'fo', title:'Fluxo de Caixa — Family Office', sub:'Orçado × realizado do Family Office, mês a mês', icon:'familia', render:renderFo},
  {id:'kanban', title:'Kanban Planejamento, Controle e Concierge', sub:'Tarefas do time: a fazer, em andamento, bloqueadas e feitas', icon:'kanban', render:renderKanban},
  {id:'senhas', title:'Senhas P&C', sub:'Listagem de senhas do P&C, aberta com a senha mestra', icon:'senhas', render:renderSenhas},
  {id:'societario', title:'Jurídico e Societário', sub:'Empresas, sócios, procurações, advogados e processos do Grupo Luxor', icon:'org', render:renderSocietario},
  {id:'comite_fo', title:'Comitê de Resultados FO', sub:'Deck trimestral do Family Office', icon:'deck', render:el=>renderApresentacao(el,'comite_fo','Comitê de Resultados FO')},
  {id:'board_fo', title:'Board', sub:'Deck trimestral do Board', icon:'board', render:el=>renderApresentacao(el,'board_fo','Board')},
  {id:'carta', title:'Carta Trimestral', sub:'Carta trimestral aos cotistas, em português e inglês', icon:'carta', render:el=>renderApresentacao(el,'carta','Carta Trimestral')},
  {id:'manual_backoffice', title:'Manual de Processos — Backoffice', sub:'Rotinas do fechamento passo a passo: scripts, caminhos e conferências', icon:'manual', render:el=>renderManual(el,'manual_backoffice','Manual de Processos — Backoffice')},
];
// Rotas que o usuário logado pode abrir (Início sempre). Fora da allowlist a
// aba nem aparece — e o dado dela nem foi baixado (ver assets/auth.js).
// Aba só entra na nav se o usuário tem permissão E o dado dela chegou. Assim
// ninguém abre um painel vazio porque o publish ainda não rodou.
function temDado(id, hub){
  if(hub.offline) return true;
  if(id==='indicadores')   return !!window.IND_DATA;
  if(id==='dre')           return !!window.DRE_DATA;
  if(id==='fluxo')         return !!window.FC_DATA;
  if(id==='inadimplencia') return !!hub.inadHtml;
  if(id==='vendas')        return !!hub.vendasHtml;
  if(id==='saldo_bancario') return true;          // lê o bucket e app_state por conta própria
  if(id==='controle_pagamentos') return true;     // idem
  if(id==='tarituba') return true;                // idem
  if(id==='shiva') return true;                   // idem
  if(id==='passivo') return true;                 // idem
  if(id==='fpg') return true;                     // idem
  if(id==='hpg') return true;                     // idem
  if(id==='fo') return true;                      // idem
  if(id==='notas_debito') return true;            // idem: lote e PDFs do bucket, no iframe
  if(id==='descontos_sulamerica') return true;    // idem: tabela, desenho e anexos do bucket, no iframe
  if(id==='kanban') return true;                  // tabelas kanban_* direto do Postgres
  if(id==='senhas') return true;                  // tabelas senhas_* (cifradas) direto do Postgres
  if(id==='societario') return true;              // fala direto com o bot das estruturas societárias
  if(id==='comite_fo' || id==='board_fo' || id==='carta') return true;  // o iframe baixa o próprio <deck>.json
  if(id==='manual_backoffice') return true;       // o iframe lê app_state e o bucket `manuais`
  return true;                                    // Projetos lê direto do Postgres
}
function allowed(){
  const hub = window.HUB || {};
  const ok = hub.dashboards || [];
  return ROUTES.filter(r => !r.id || (ok.includes(r.id) && temDado(r.id, hub)));
}
const byId = id => allowed().find(r=>r.id===id) || ROUTES[0];

/* ---- menu em pastas (13/11/2026, organização do Arthur) ----
   Aqui mora só QUEM fica em qual pasta: id solto é link no primeiro nível; objeto é pasta.
   Aba nova que não entrar em lugar nenhum aparece solta no primeiro nível — nunca some
   do menu por esquecimento.
   A ORDEM é do menuDoUsuario (regra dele, 18/11/2026): Início; abas soltas em ordem
   alfabética; pastas em ordem alfabética, com as abas de dentro também em ordem.
   Regra dele: TODO fluxo de caixa novo (como o do Tarituba) entra na pasta
   "Fluxo de Caixa". O "Fluxo de Caixa — Orçado × Realizado" do grupo fica em
   Orçado × Realizado, ao lado do DRE. */
/* Cada pasta é também um SETOR no Início: um cartão que abre `#/setor/<pasta>` com as
   abas dela. `icone` é a chave em ICON; pasta nova sem ícone cai no de pasta. */
const MENU = [
  '', 'indicadores',
  {pasta:'orcado', titulo:'Orçado × Realizado', icone:'s_orcado', itens:['fluxo','dre']},
  {pasta:'fluxos', titulo:'Fluxo de Caixa', icone:'s_fluxos', itens:['tarituba','shiva','passivo','fpg','hpg','fo']},
  {pasta:'controles', titulo:'Controles Financeiros', icone:'s_controles', itens:['inadimplencia','vendas','saldo_bancario','controle_pagamentos','notas_debito','descontos_sulamerica']},
  {pasta:'apresentacoes', titulo:'Apresentações', icone:'s_apresentacoes', itens:['comite_fo','board_fo','carta']},
  {pasta:'tarefas', titulo:'Kanban e Projetos', icone:'s_tarefas', itens:['kanban','projetos','senhas']},
  {pasta:'manuais', titulo:'Manuais', icone:'s_manuais', itens:['manual_backoffice']},
  'societario',
];
const PASTA_ICO='M3 7.5A1.5 1.5 0 014.5 6H9.2l1.8 2h8.5A1.5 1.5 0 0121 9.5v8A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5z';
const pastaDe = id => MENU.find(m=>typeof m==='object' && m.itens.includes(id));
// pastas abertas, por navegador (como o menu recolhido)
const pastasAbertas=()=>{try{return new Set(JSON.parse(localStorage.getItem('pc-pastas')||'[]'));}catch(e){return new Set();}};
function salvaPastas(s){try{localStorage.setItem('pc-pastas',JSON.stringify([...s]));}catch(e){}}

/* menu já resolvido pelo que o usuário pode abrir: [{rota}|{pasta, titulo, rotas}] */
function menuDoUsuario(){
  const ok=new Map(allowed().map(r=>[r.id,r]));
  const usados=new Set();
  const out=[];
  for(const m of MENU){
    if(typeof m==='string'){ if(ok.has(m)){ out.push({rota:ok.get(m)}); usados.add(m); } continue; }
    const rotas=m.itens.filter(id=>ok.has(id)).map(id=>ok.get(id));
    m.itens.forEach(id=>usados.add(id));
    if(rotas.length) out.push({pasta:m.pasta, titulo:m.titulo, icone:m.icone, rotas});
  }
  for(const [id,r] of ok) if(!usados.has(id)) out.push({rota:r});
  return ordenarMenu(out);
}
const alfa=(a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'});
function ordenarMenu(out){
  const inicio=out.filter(m=>m.rota && !m.rota.id);
  const soltas=out.filter(m=>m.rota && m.rota.id).sort((a,b)=>alfa(a.rota.title,b.rota.title));
  const pastas=out.filter(m=>m.pasta)
    .map(m=>({...m, rotas:[...m.rotas].sort((a,b)=>alfa(a.title,b.title))}))
    .sort((a,b)=>alfa(a.titulo,b.titulo));
  return [...inicio, ...soltas, ...pastas];
}

function linkNav(r){
  const a=document.createElement('a'); a.href='#/'+r.id; a.className=r.soon?'locked':''; a.title=r.title;
  a.innerHTML=`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[r.icon]}"/></svg><span>${r.title}</span>`;
  return a;
}
function buildNav(){
  const nav=document.getElementById('nav'); nav.innerHTML='';
  const abertas=pastasAbertas();
  for(const m of menuDoUsuario()){
    if(m.rota){ nav.appendChild(linkNav(m.rota)); continue; }
    const g=document.createElement('div');
    g.className='pasta'+(abertas.has(m.pasta)?' aberta':''); g.dataset.pasta=m.pasta;
    const b=document.createElement('button'); b.type='button'; b.className='pasta-cab'; b.title=m.titulo;
    b.setAttribute('aria-expanded', abertas.has(m.pasta)?'true':'false');
    b.innerHTML=`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="${PASTA_ICO}"/></svg><span>${m.titulo}</span>`+
      `<svg class="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`;
    b.onclick=()=>{
      const s=pastasAbertas();
      const abre=!g.classList.contains('aberta');
      g.classList.toggle('aberta',abre); b.setAttribute('aria-expanded',abre?'true':'false');
      abre?s.add(m.pasta):s.delete(m.pasta); salvaPastas(s);
    };
    const filhos=document.createElement('div'); filhos.className='pasta-itens';
    m.rotas.forEach(r=>filhos.appendChild(linkNav(r)));
    g.append(b,filhos); nav.appendChild(g);
  }
}
function router(){
  clearCharts();
  // `#/kanban?card=<id>`: o que vem depois do `?` é da aba (link direto de um card)
  const [id, qs]=(location.hash.replace(/^#\/?/,'')||'').split('?');
  // `#/setor/<pasta>`: a tela do setor. Setor que o usuário não enxerga (nenhuma aba
  // liberada lá dentro) não existe para ele: cai no Início, como uma aba qualquer.
  const setor=id.startsWith('setor/') && setorDoUsuario(id.slice(6));
  const r=setor ? {id, title:setor.titulo, sub:'Setor',
                   render:el=>renderSetor(el,setor), pasta:setor.pasta}
                : byId(id);
  document.getElementById('pageTitle').textContent=r.title;
  document.getElementById('pageSub').textContent=r.sub;
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('active',a.getAttribute('href')==='#/'+id));
  // a pasta da aba aberta abre junto (link direto, Início) — e fica aberta
  const p=r.pasta ? {pasta:r.pasta} : pastaDe(r.id), g=p && document.querySelector(`#nav .pasta[data-pasta="${p.pasta}"]`);
  if(g && !g.classList.contains('aberta')){
    g.classList.add('aberta'); g.querySelector('.pasta-cab').setAttribute('aria-expanded','true');
    const s=pastasAbertas(); s.add(p.pasta); salvaPastas(s);
  }
  const c=document.getElementById('content'); c.className='content'; c.innerHTML=''; r.render(c, new URLSearchParams(qs||'')); window.scrollTo(0,0);
}

/* ---- helpers UI ---- */
function seg(id,opts,val,cb){
  return `<div class="seg" id="${id}">`+opts.map(o=>`<button data-v="${o}" class="${o===val?'on':''}">${o}</button>`).join('')+`</div>`;
}
function bindSeg(id,cb){const g=document.getElementById(id);g.onclick=e=>{const b=e.target.closest('button');if(!b)return;g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));cb();};}
const segVal=id=>document.querySelector('#'+id+' button.on').dataset.v;

/* ---- Início: setores ----
   O Início mostra um cartão por SETOR (as pastas do menu). O setor abre a sua tela
   (`#/setor/<pasta>`), com um cartão por aba. As abas soltas, que não têm setor, ficam
   numa faixa de "Acesso direto" em cima dos setores. Tudo sai do menuDoUsuario: quem não tem acesso
   a nenhuma aba de um setor não vê o setor, e aba nova aparece aqui sozinha. */
const svgIco=(d,cls='ico')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const SETA='M5 12h14M13 6l6 6-6 6';
const qtdPaineis=n=>n===1?'1 painel':n+' painéis';
const setorDoUsuario=pasta=>menuDoUsuario().find(m=>m.pasta===pasta);
/* Dentro do setor o nome dele não precisa se repetir em cada cartão:
   "Fluxo de Caixa — Shiva" vira "Shiva"; "DRE — Orçado × Realizado" vira "DRE". */
function tituloNoSetor(t,setor){
  const s=setor.titulo;
  if(t.startsWith(s+' — ')) return t.slice(s.length+3);
  if(t.endsWith(' — '+s))   return t.slice(0,-(s.length+3));
  return t;
}
function cartaoPainel(r,titulo){
  return `<a class="painel-card" href="#/${r.id}">
      <span class="painel-ico">${svgIco(ICON[r.icon])}</span>
      <span class="painel-txt"><b>${titulo||r.title}</b>${r.sub?`<small>${r.sub}</small>`:''}</span>
      ${svgIco(SETA,'seta')}</a>`;
}
function renderHome(el){
  const menu=menuDoUsuario();
  const setores=menu.filter(m=>m.pasta);
  const soltas=menu.filter(m=>m.rota && m.rota.id).map(m=>m.rota);
  const cartaoSetor=m=>{
    const nomes=m.rotas.map(r=>tituloNoSetor(r.title,m));
    return `<a class="setor-card" href="#/setor/${m.pasta}">
      <span class="setor-topo">
        <span class="setor-ico">${svgIco(ICON[m.icone]||PASTA_ICO)}</span>
        <span class="setor-qtd">${qtdPaineis(m.rotas.length)}</span>
      </span>
      <h2>${m.titulo}</h2>
      <span class="setor-itens">${nomes.join('<i>·</i>')}</span>
      <span class="setor-abrir">Abrir ${svgIco(SETA,'seta')}</span></a>`;
  };
  el.innerHTML=`<div class="hero home-hero"><h1>Planejamento &amp; Controle</h1>
      <p>Escolha um setor para ver os painéis dele.</p></div>
    ${soltas.length?`<h2 class="home-pasta home-pasta-topo">Acesso direto</h2>
      <div class="paineis">${soltas.map(r=>cartaoPainel(r)).join('')}</div>
      <h2 class="home-pasta">Setores</h2>`:''}
    <div class="setores">${setores.map(cartaoSetor).join('')}</div>`;
}
function renderSetor(el,setor){
  el.innerHTML=`<a class="voltar" href="#/">${svgIco('M19 12H5M11 6l-6 6 6 6','ico')}Início</a>
    <div class="setor-cab">
      <span class="setor-ico">${svgIco(ICON[setor.icone]||PASTA_ICO)}</span>
      <div><h1>${setor.titulo}</h1><p>${qtdPaineis(setor.rotas.length)}</p></div>
    </div>
    <div class="paineis">${setor.rotas.map(r=>cartaoPainel(r,tituloNoSetor(r.title,setor))).join('')}</div>`;
}

/* ---- Indicadores Financeiros ---- */
/* Duas visões da MESMA base: "Individual" (um índice, KPIs vindos da fonte) e
   "Comparar" (até 5 índices no mesmo período, rebaseados em 100). */
function renderIndicadores(el){
  const D=window.IND_DATA;
  if(!D){el.innerHTML='<div class="empty">Dados não carregados. Rode <code>python tools/build_data.py</code>.</div>';return;}
  const online=window.HUB && window.HUB.sb && !window.HUB.offline && window.HUB_REPROCESSAR;
  el.innerHTML=`<div class="toolbar" style="margin-bottom:14px">
      <div class="field"><label>Modo</label>${seg('indModo',['Individual','Comparar'],'Individual')}</div>
      ${online?`<div class="field"><label>&nbsp;</label>
        <button type="button" class="btn-ghost" id="indAtualizar" title="Roda agora, na Azure, os mesmos jobs do agendamento">Atualizar agora</button></div>
      <div class="field"><label>&nbsp;</label><span class="hint" id="indReproc" style="align-self:center"></span></div>`:''}
    </div><div id="indBody"></div>`;
  const body=document.getElementById('indBody');
  const go=()=>{clearCharts();body.innerHTML='';(segVal('indModo')==='Comparar'?indComparar:indIndividual)(body,D);};
  bindSeg('indModo',go);
  go();
  if(online) ligarAtualizarIndicadores();
}

/* "Atualizar agora" do Indicadores (18/11/2026): a Edge Function `reprocessar` confere
   hub_can('indicadores') e chama o pc_indicadores na Azure, que roda os mesmos dois jobs do
   agendamento (índices no Blob, depois o snapshot do hub) e grava `indicadores.status.json`.
   É pelo `quando` desse arquivo que se sabe que terminou; aí o snapshot novo é baixado e a
   aba redesenhada. */
function ligarAtualizarIndicadores(){
  const sb=()=>window.HUB.sb;
  const baixar=async nome=>{
    const r=await sb().storage.from('hub-data').download(nome);
    return r.data ? JSON.parse(await r.data.text()) : null;
  };
  const status=async()=>{try{return await baixar('indicadores.status.json');}catch(e){return null;}};
  window.HUB_REPROCESSAR.ligar({
    painel:'indicadores',
    botao:document.getElementById('indAtualizar'),
    status:document.getElementById('indReproc'),
    cliente:sb,
    limite:25*60000,
    aguardando:'pedido enviado — a Azure está rodando os índices e depois o painel (alguns minutos)…',
    lerCarimbo:async()=>{const s=await status(); return s ? s.quando : null;},
    aoConcluir:async()=>{
      const s=await status();
      if(s && !s.ok) return {texto:'não atualizado: '+s.mensagem, erro:true};
      const novo=await baixar('indicadores.json');
      if(novo) window.IND_DATA=novo;
      router();
      return {texto:(s && s.mensagem) || 'atualizado agora.'};
    }
  });
}

function indIndividual(el,D){
  const inds=D.indices, def=inds.includes('Dólar')?'Dólar':inds[0];
  const fantasy=new Set(D.fantasy||[]);
  const monthly=new Set(D.monthly||[]);   // séries de fechamento de mês (ex.: Resultado FO)
  const parcial36=D.parcial36||{};        // {índice: meses} — 36M vira acumulado do período
  let zoomState=null;         // {start,end} preservado entre trocas de ticker
  let refDate=null;           // data dos KPIs; null = última disponível da série
  el.innerHTML=`
    <div class="toolbar">
      <div class="field"><label>Índice / Fundo</label>
        <select id="ind">${inds.map(f=>`<option ${f===def?'selected':''}>${f}</option>`).join('')}</select></div>
      <div class="field"><label>Data de referência</label>
        <input type="date" id="refDate"></div>
      <div class="field"><label>&nbsp;</label>
        <button type="button" class="btn-ghost" id="refLast">Última</button></div>
    </div>
    <div class="grid g-6" id="kpis" style="margin-bottom:10px"></div>
    <div id="indNote" class="hint" style="margin:0 0 16px"></div>
    <div class="card">
      <div class="card-title"><h2 id="chTitle">Cotação</h2><span class="muted" id="fant"></span></div>
      <div id="measure" class="measure"></div>
      <div id="chart" class="chart tall"></div>
    </div>
    <div class="card" style="margin-top:16px"><div class="card-title"><h2>Histórico</h2><span class="muted" id="rowCount"></span></div>
      <div class="tbl-wrap" style="max-height:520px"><table class="data"><thead><tr>
        <th>Data</th><th id="thCota">Cotação</th><th>% Dia</th><th>% MTD</th><th>% QTD</th><th>% YTD</th><th id="th36">% 36M</th>
      </tr></thead><tbody id="rows"></tbody></table></div></div>`;

  const draw=()=>{
    clearCharts();
    const f=document.getElementById('ind').value;
    const rows=D.rows[f]; // [data,px,dia,mtd,qtr,ytd,m36] asc
    const fant=fantasy.has(f), mens=monthly.has(f);
    document.getElementById('chTitle').textContent=(fant?'Índice (base 100) — ':'Cotação — ')+f;
    document.getElementById('fant').textContent=mens?'série mensal (fechamento de mês)'
      :fant?'cotação sintética (sem preço de mercado)':'';
    document.getElementById('thCota').textContent=fant?'Índice':'Cotação';
    // KPIs na DATA DE REFERÊNCIA (padrão: última disponível). A série pode não
    // ter a data exata escolhida (fim de semana, feriado, série mensal), então
    // usa o último ponto <= a data.
    const datas=rows.map(r=>r[0]);
    const idxAte=d=>{let k=-1;for(let i=0;i<datas.length;i++){if(datas[i]<=d)k=i;else break;}return k;};
    const inp=document.getElementById('refDate');
    inp.min=datas[0]; inp.max=datas[datas.length-1];
    let ri=refDate?idxAte(refDate):rows.length-1;
    if(ri<0) ri=rows.length-1;                 // data antes do início da série
    inp.value=datas[ri];
    const ref=rows[ri], ehUltima=ri===rows.length-1;
    // Série com menos de 36 meses: a coluna traz o acumulado do período todo.
    // Rótulo muda junto, senão parece 36 meses e vira comparação errada.
    const mesesParc=parcial36[f]||0;
    const lbl36=mesesParc?`% Acum. ${mesesParc}M`:'% 36M';
    document.getElementById('th36').textContent=lbl36;
    document.getElementById('kpis').innerHTML=[
      [fant?(ehUltima?'Último índice':'Índice'):'Cotação',fmt.num(ref[1]),fmt.br(ref[0]),''],
      ['% Dia',fmt.pct(ref[2]),'',cls(ref[2])],
      ['% MTD',fmt.pct(ref[3]),'',cls(ref[3])],
      ['% QTD',fmt.pct(ref[4]),'',cls(ref[4])],
      ['% YTD',fmt.pct(ref[5]),'',cls(ref[5])],
      [lbl36,fmt.pct(ref[6]),mesesParc?'desde '+fmt.mesano(rows[0][0]):'',cls(ref[6])],
    ].map(([l,v,s,c])=>`<div class="card kpi"><div class="label">${l}</div><div class="val ${c}">${v}</div><div class="delta">${s||'&nbsp;'}</div></div>`).join('');
    document.getElementById('refLast').disabled=ehUltima;
    // nota: 36M/YTD indisponíveis por histórico curto (não é erro)
    const has36=rows.some(r=>r[6]!=null), hasYtd=rows.some(r=>r[5]!=null), ini=rows[0][0].slice(0,4);
    const notes=[];
    if(!ehUltima) notes.push(`Indicadores em ${fmt.br(ref[0])}, não na última data disponível (${fmt.br(datas[datas.length-1])}).`);
    if(mens) notes.push(`Série mensal: % Dia não se aplica; % MTD é a variação do mês fechado.`);
    if(mesesParc) notes.push(`Série tem ${mesesParc} meses: no lugar do % 36M, a coluna mostra o acumulado desde o início — não é comparável com quem tem 36 meses.`);
    else if(!has36) notes.push(`% 36M requer 36 meses de histórico — indisponível (série inicia em ${ini}).`);
    if(!hasYtd) notes.push(`% YTD indisponível para o ano de início da série.`);
    document.getElementById('indNote').textContent=notes.join(' ');
    // Padrão = período completo. Antes abria nos últimos 180 pontos, o que
    // escondia o histórico logo de cara.
    const s0 = zoomState? zoomState.start : 0;
    const e0 = zoomState? zoomState.end   : 100;
    const chart=mkChart(document.getElementById('chart'),Object.assign(baseOpt(),{
      legend:{show:false},grid:{left:64,right:24,top:18,bottom:64},
      dataZoom:zoom().map(z=>Object.assign(z,{start:s0,end:e0})),
      xAxis:axis({type:'category',data:rows.map(r=>r[0]),boundaryGap:false,axisLabel:{color:C.ink3,formatter:v=>fmt.br(v)}}),
      yAxis:axis({type:'value',scale:true,axisLabel:{color:C.ink3,formatter:v=>v.toFixed(2)}}),
      series:[{name:f,type:'line',smooth:true,symbol:'none',data:rows.map(r=>r[1]),
        lineStyle:{color:C.orange,width:2.2},
        areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:'rgba(255,164,0,.26)'},{offset:1,color:'rgba(255,164,0,0)'}])}}]
    }));
    // período definido SÓ pela barra de seleção (dataZoom). Tabela + variação seguem ela.
    const n=rows.length;
    const idxRange=(st,en)=>[Math.max(0,Math.floor(st/100*(n-1))),Math.min(n-1,Math.ceil(en/100*(n-1)))];
    const renderTable=(lo,hi)=>{
      const sub=rows.slice(lo,hi+1);
      document.getElementById('rowCount').textContent=sub.length+' de '+n+' pontos · '+fmt.br(rows[lo][0])+' a '+fmt.br(rows[hi][0]);
      document.getElementById('rows').innerHTML=[...sub].reverse().map(r=>`<tr>
        <td>${fmt.br(r[0])}</td><td>${fmt.num(r[1])}</td>
        <td class="${cls(r[2])}">${fmt.pct(r[2])}</td><td class="${cls(r[3])}">${fmt.pct(r[3])}</td>
        <td class="${cls(r[4])}">${fmt.pct(r[4])}</td><td class="${cls(r[5])}">${fmt.pct(r[5])}</td>
        <td class="${cls(r[6])}">${fmt.pct(r[6])}</td></tr>`).join('');
    };
    const measure=(lo,hi,label)=>{
      const p0=rows[lo][1],p1=rows[hi][1],pct=(p1/p0-1)*100;
      document.getElementById('measure').innerHTML=`${label} <b>${fmt.br(rows[lo][0])} → ${fmt.br(rows[hi][0])}</b>`
        +` · Variação <b class="${cls(pct)}">${fmt.pct(pct)}</b> · ${fmt.num(p0)} → ${fmt.num(p1)}`
        +(label==='Janela'?' <span class="hint">· arraste sobre o gráfico p/ medir um recorte</span>':'');
    };
    const setArea=(a,b)=>chart.setOption({series:[{markArea:{silent:true,itemStyle:{color:'rgba(255,164,0,.16)'},
      data:[[{xAxis:rows[Math.min(a,b)][0]},{xAxis:rows[Math.max(a,b)][0]}]]}}]});
    const clearArea=()=>chart.setOption({series:[{markArea:{data:[]}}]});
    // BARRA: só janela de tempo (tabela + variação da janela)
    let winLo,winHi;
    const applyWindow=(st,en)=>{[winLo,winHi]=idxRange(st,en);renderTable(winLo,winHi);measure(winLo,winHi,'Janela');clearArea();};
    chart.on('dataZoom',()=>{const dz=chart.getOption().dataZoom[0];zoomState={start:dz.start,end:dz.end};applyWindow(dz.start,dz.end);});
    applyWindow(s0,e0);
    // CLIQUE+ARRASTA: mede variação de um recorte, sem mexer no tempo
    const zr=chart.getZr(); let measuring=false,startIdx=null,dragged=false;
    const idxAt=e=>{if(!chart.containPixel({gridIndex:0},[e.offsetX,e.offsetY]))return null;
      return Math.max(0,Math.min(rows.length-1,Math.round(chart.convertFromPixel({xAxisIndex:0},e.offsetX))));};
    zr.on('mousedown',e=>{const i=idxAt(e);if(i==null)return;measuring=true;startIdx=i;dragged=false;});
    zr.on('mousemove',e=>{if(!measuring)return;const j=idxAt(e);if(j==null||j===startIdx)return;dragged=true;
      measure(Math.min(startIdx,j),Math.max(startIdx,j),'Recorte');setArea(startIdx,j);});
    zr.on('mouseup',()=>{if(!measuring)return;measuring=false;if(!dragged){measure(winLo,winHi,'Janela');clearArea();}});
  };
  document.getElementById('ind').onchange=draw;
  document.getElementById('refDate').onchange=e=>{refDate=e.target.value||null;draw();};
  document.getElementById('refLast').onclick=()=>{refDate=null;draw();};
  draw();
}

/* Comparar índices: em preço não dá — Dólar (~5), IBOV (~130k) e os sintéticos
   base-100 não cabem no mesmo eixo. Cada série vira 100 no primeiro ponto do
   período e o gráfico mostra variação acumulada: é o mesmo cálculo da barra
   "Variação" da visão individual (p1/p0-1), sem métrica nova. Eixo de TEMPO
   (não categoria) porque série mensal (Resultado FO) e diária convivem aqui. */
const CMP_CORES=['#FFA400','#2E97A6','#D9D9D9','#F6C000','#FF0000'];

function indComparar(el,D){
  const inds=D.indices, monthly=new Set(D.monthly||[]), MAX=CMP_CORES.length;
  const ts=d=>{const[y,m,dd]=d.split('-');return new Date(+y,+m-1,+dd).getTime();};
  const iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const maior=(a,b)=>a>b?a:b;
  const recua=(d,meses)=>{const[y,m,dd]=d.split('-').map(Number);const x=new Date(y,m-1-meses,dd);
    return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');};
  const minD=inds.reduce((a,f)=>{const d=D.rows[f][0][0];return d<a?d:a;},'9999-12-31');
  const maxD=inds.reduce((a,f)=>{const r=D.rows[f];const d=r[r.length-1][0];return d>a?d:a;},'0000-01-01');
  const PRESETS={'3M':3,'12M':12,'36M':36};
  const iniDe=p=>p==='Máx'?minD:p==='YTD'?maior(maxD.slice(0,4)+'-01-01',minD):maior(recua(maxD,PRESETS[p]),minD);
  const pref=['Dólar','CDI','IBOV','IPCA'].filter(f=>inds.includes(f));
  const sel=(pref.length>=2?pref.slice(0,2):inds.slice(0,2));
  let grao=null;              // null = segue a seleção; 'Diária'/'Mensal' = escolha do usuário

  el.innerHTML=`
    <div class="toolbar">
      <div class="field" style="flex:1 1 100%"><label>Índices (até ${MAX})</label>
        <div class="chips" id="cmpChips"></div></div>
      <div class="field"><label>De</label><input type="date" id="cmpIni" min="${minD}" max="${maxD}" value="${iniDe('12M')}"></div>
      <div class="field"><label>Até</label><input type="date" id="cmpFim" min="${minD}" max="${maxD}" value="${maxD}"></div>
      <div class="field"><label>Período</label>${seg('cmpPreset',['3M','12M','36M','YTD','Máx'],'12M')}</div>
    </div>
    <div class="grid g-6" id="cmpKpis" style="margin-bottom:16px"></div>
    <div class="card">
      <div class="card-title"><h2>Variação acumulada — base 100</h2><span class="muted" id="cmpPer"></span></div>
      <div id="cmpChart" class="chart tall"></div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="card-title"><h2>Histórico</h2><span class="muted" id="cmpCount"></span>
        <span style="margin-left:auto">${seg('cmpGrao',['Diária','Mensal'],'Diária')}</span></div>
      <div class="tbl-wrap" style="max-height:520px"><table class="data" id="cmpTbl" style="table-layout:auto"></table></div>
    </div>`;

  const chips=document.getElementById('cmpChips');
  const pintaChips=()=>{
    chips.innerHTML=inds.map(f=>{
      const i=sel.indexOf(f), on=i>=0, cheio=!on&&sel.length>=MAX;
      return `<button type="button" data-f="${f}" class="${on?'on':''}"${cheio?' disabled':''}`
        +`${on?` style="color:${CMP_CORES[i]}"`:''}><i class="dot"></i>${f}</button>`;
    }).join('');
  };
  chips.onclick=e=>{
    const b=e.target.closest('button'); if(!b||b.disabled)return;
    const f=b.dataset.f, i=sel.indexOf(f);
    if(i>=0){ if(sel.length===1)return; sel.splice(i,1); }   // nunca fica vazio
    else { if(sel.length>=MAX)return; sel.push(f); }
    pintaChips(); draw();
  };

  const draw=()=>{
    clearCharts();
    const a=document.getElementById('cmpIni').value||minD, b=document.getElementById('cmpFim').value||maxD;
    const lo=a<=b?a:b, hi=a<=b?b:a;
    document.getElementById('cmpPer').textContent=fmt.br(lo)+' a '+fmt.br(hi)+' · 100 = primeiro ponto de cada série no período';
    // cada série rebaseada no SEU primeiro ponto dentro do período: série que
    // começa depois (ou é mensal) não some, só parte de onde tem dado.
    const series=sel.map((f,i)=>{
      const pts=D.rows[f].filter(r=>r[0]>=lo&&r[0]<=hi&&r[1]!=null);
      const base=pts.length?pts[0][1]:null;
      return {nome:f,cor:CMP_CORES[i],pts,base,
        idx:base?pts.map(r=>[ts(r[0]),r[1]/base*100]):[],
        varPct:base?(pts[pts.length-1][1]/base-1)*100:null};
    });
    // Diferença sempre contra a 1ª série escolhida — com duas, é o spread que
    // interessa; com mais, todas leem contra a mesma base em vez de virar
    // combinação de pares. Em pontos percentuais: é diferença entre duas
    // variações, não variação de variação.
    const difBase=series[0];
    // Diferença = razão entre os dois acumulados, em %: quanto R$1 na série
    // virou em relação a R$1 na outra. Com 123,56 contra 138,70, é
    // 123,56/138,70-1 = -10,92%.
    const difPct=(a,b)=>(a==null||b==null||1+b/100===0)?null:((1+a/100)/(1+b/100)-1)*100;
    // Com DUAS séries a diferença ganha card próprio, com as duas parcelas à
    // vista. Com três ou mais isso viraria um card por par, então cada série
    // carrega a sua contra a base dentro do próprio card.
    const par=series.length===2&&series.every(s=>s.varPct!=null);
    const cards=series.map((s,i)=>{
      const dif=(!par&&i>0)?difPct(s.varPct,difBase.varPct):null;
      return `<div class="card kpi">
      <div class="label"><i class="dot" style="color:${s.cor}"></i> ${s.nome}</div>
      <div class="val ${cls(s.varPct)}">${fmt.pct(s.varPct)}</div>
      <div class="delta">${s.pts.length?fmt.br(s.pts[0][0])+' → '+fmt.br(s.pts[s.pts.length-1][0])+' · '+s.pts.length+' pts':'sem dado no período'}</div>
      ${dif==null?'':`<div class="delta ${cls(dif)}">${fmt.pct(dif)} vs ${difBase.nome}</div>`}
    </div>`;});
    if(par){
      const d=difPct(series[1].varPct,series[0].varPct);
      cards.push(`<div class="card kpi">
        <div class="label">Diferença</div>
        <div class="val ${cls(d)}">${fmt.pct(d)}</div>
        <div class="delta">${series[1].nome} ${fmt.pct(series[1].varPct)} vs ${series[0].nome} ${fmt.pct(series[0].varPct)}</div>
      </div>`);
    }
    document.getElementById('cmpKpis').innerHTML=cards.join('');
    const dias=(ts(hi)-ts(lo))/864e5;
    const rotX=v=>dias<=180?fmt.br(iso(v)).slice(0,5):fmt.mesano(iso(v));
    mkChart(document.getElementById('cmpChart'),Object.assign(baseOpt(),{
      legend:{show:false},grid:{left:56,right:24,top:18,bottom:28},
      tooltip:{trigger:'axis',backgroundColor:'#0b1f24',borderColor:C.line,textStyle:{color:C.ink},
        axisPointer:{lineStyle:{color:C.ink3}},
        // O tooltip do eixo de tempo só lista quem tem ponto NAQUELE instante —
        // série mensal contra diária deixaria o FO de fora em 29 de cada 30
        // dias. Aqui cada série entra com o último ponto até a data, e a data
        // dele aparece quando é anterior à do cursor: some ninguém, e ninguém
        // lê um valor mensal como se fosse do dia.
        formatter:ps=>{
          if(!ps.length)return'';
          const t=ps[0].axisValue;
          const linhas=series.filter(s=>s.idx.length).map(s=>{
            let k=-1;
            for(let i=0;i<s.idx.length;i++){ if(s.idx[i][0]<=t) k=i; else break; }
            if(k<0)return '';
            const [tp,v]=s.idx[k];
            return `<span style="color:${s.cor}">●</span> ${s.nome} <b>${fmt.pct(v-100)}</b>`
              +(tp===t?'':` <span style="color:${C.ink3}">${fmt.br(iso(tp))}</span>`);
          }).filter(Boolean);
          return fmt.br(iso(t))+'<br>'+linhas.join('<br>');
        }},
      xAxis:axis({type:'time',axisLabel:{color:C.ink3,formatter:rotX}}),
      yAxis:axis({type:'value',scale:true,axisLabel:{color:C.ink3,formatter:v=>v.toFixed(0)}}),
      series:series.filter(s=>s.idx.length).map((s,i)=>({name:s.nome,type:'line',smooth:true,symbol:'none',
        data:s.idx,lineStyle:{color:s.cor,width:2.2},itemStyle:{color:s.cor},
        markLine:i?undefined:{silent:true,symbol:'none',label:{show:false},
          lineStyle:{color:C.ink3,type:'dashed',width:1},data:[{yAxis:100}]}}))
    }));
    // tabela: união das datas das séries escolhidas; célula vazia = série sem
    // ponto naquele dia (mensal, feriado local, início mais tarde).
    const datas=[...new Set([].concat(...series.map(s=>s.pts.map(r=>r[0]))))].sort();
    const mapa=series.map(s=>{const m={};if(s.base)s.pts.forEach(r=>{m[r[0]]=r[1]/s.base*100;});return m;});
    // Granularidade da tabela. Série mensal contra diária em linha diária deixa
    // a coluna do mensal (e a da diferença) vazia em 29 de cada 30 linhas — é o
    // fechamento que interessa ali. Por isso o padrão vira Mensal assim que
    // entra uma série mensal; o seg troca à mão e a escolha manda daí em diante.
    const temMensal=series.some(s=>monthly.has(s.nome));
    const graoEf=grao||(temMensal?'Mensal':'Diária');
    document.querySelectorAll('#cmpGrao button').forEach(b=>b.classList.toggle('on',b.dataset.v===graoEf));
    // No fechamento cada série entra com o último valor até aquela data — mesma
    // regra do tooltip. A diária cai no último pregão do mês, a mensal no
    // próprio fechamento.
    const valorAte=(s,d)=>{
      if(!s.base)return null;
      let v=null;
      for(const r of s.pts){ if(r[0]<=d) v=r[1]; else break; }
      return v==null?null:v/s.base*100;
    };
    let linhas;
    if(graoEf==='Mensal'){
      const fim={};
      datas.forEach(d=>{const k=d.slice(0,7); if(!fim[k]||d>fim[k]) fim[k]=d;});
      linhas=Object.values(fim).sort().map(d=>[d,series.map(s=>valorAte(s,d))]);
    }else{
      linhas=datas.map(d=>[d,mapa.map(m=>m[d]==null?null:m[d])]);
    }
    // Coluna de diferença só com DUAS séries: com três ou mais viraria uma
    // coluna por par.
    const dif2=series.length===2;
    document.getElementById('cmpTbl').innerHTML=
      `<thead><tr><th>Data</th>${series.map(s=>`<th>${s.nome}${monthly.has(s.nome)?' <span class="ms-sub">mensal</span>':''}</th>`).join('')}`
      +`${dif2?`<th>Dif. <span class="ms-sub">${series[1].nome} vs ${series[0].nome}</span></th>`:''}</tr></thead>`
      +`<tbody>${[...linhas].reverse().map(([d,vs])=>{
        // os valores já são índices base 100, então a razão entre eles é a
        // própria diferença em % — mesma conta do card.
        const dif=dif2&&vs[0]!=null&&vs[1]!=null&&vs[0]!==0?(vs[1]/vs[0]-1)*100:null;
        return `<tr><td>${fmt.br(d)}</td>`
          +vs.map(v=>v==null?'<td>—</td>':`<td class="${cls(v-100)}">${fmt.pct(v-100)}</td>`).join('')
          +(dif2?(dif==null?'<td>—</td>':`<td class="${cls(dif)}">${fmt.pct(dif)}</td>`):'')
          +`</tr>`;}).join('')}</tbody>`;
    document.getElementById('cmpCount').textContent=linhas.length
      ? linhas.length+(graoEf==='Mensal'?' fechamentos · ':' datas · ')
        +fmt.br(linhas[0][0])+' a '+fmt.br(linhas[linhas.length-1][0])
      : 'sem dado no período';
  };

  const limpaPreset=()=>document.querySelectorAll('#cmpPreset button').forEach(x=>x.classList.remove('on'));
  bindSeg('cmpPreset',()=>{
    document.getElementById('cmpIni').value=iniDe(segVal('cmpPreset'));
    document.getElementById('cmpFim').value=maxD; draw();
  });
  document.getElementById('cmpIni').onchange=()=>{limpaPreset();draw();};
  document.getElementById('cmpFim').onchange=()=>{limpaPreset();draw();};
  bindSeg('cmpGrao',()=>{grao=segVal('cmpGrao');draw();});
  pintaChips(); draw();
}

/* ---- DRE ---- */
function renderDRE(el){
  const D=window.DRE_DATA;
  if(!D){el.innerHTML='<div class="empty">Dados não carregados. Rode <code>python tools/build_data.py</code>.</div>';return;}
  const leafSet=new Set(D.naturezas.filter(n=>!n[1]).map(n=>n[0]));
  // linha de resultado (nome muda por ano: 2023 "RESULTADO APÓS...", 2024+ "FLUXO DE CAIXA APÓS...")
  const resultRe=/(RESULTADO|FLUXO DE CAIXA).*AP[ÓO]S (OS )?INVESTIMENTOS/i;
  const comboHasResult=(m,cc)=>D.ytd.rows.some(r=>r[0]===m&&r[1]===cc&&resultRe.test(r[3]));
  const NAT_ALL='Resultado após investimentos';  // rótulo do modo default
  const accOpts=[...D.acumulados];  // faixa única (sem "Todos" — somar faixas = duplo-contagem)
  // Acumulado padrão = última faixa YTD com dado no ano mais recente (até o mês atual)
  const latestAno=Math.max(...D.anos);
  const accData=[...new Set(D.ytd.rows.filter(r=>r[4]===latestAno).map(r=>r[2]))].sort();
  const defAcc=accData[accData.length-1]||accOpts[accOpts.length-1];
  const defModelo=D.modelos.includes('Caixa')?'Caixa':D.modelos[0];
  const defCC=D.centros.includes('HPG')?'HPG':D.centros[0];
  let natMode='result';             // 'result' = linha de resultado (default) | 'set' = selecionadas
  const natSel=new Set();
  el.innerHTML=`
    <div class="toolbar">
      <div class="field"><label>Modelo</label>${seg('modelo',D.modelos,defModelo)}</div>
      <div class="field"><label>Centro de Custo</label>${seg('cc',D.centros,defCC)}</div>
      <div class="field"><label>Acumulado</label>
        <select id="acc">${accOpts.map(a=>`<option ${a===defAcc?'selected':''}>${a}</option>`).join('')}</select></div>
      <div class="field" style="flex:1;min-width:260px"><label>Natureza</label>
        <div class="ms" id="natMs">
          <button type="button" class="ms-btn" id="natBtn"><span class="ms-txt">${NAT_ALL}</span></button>
          <div class="ms-panel" id="natPanel" hidden>
            <div class="ms-head">
              <input type="search" class="ms-search" id="natSearch" placeholder="buscar natureza…">
              <button type="button" class="ms-clear" id="natClear">Limpar</button>
            </div>
            <label class="ms-all"><input type="checkbox" id="natAll" checked> ${NAT_ALL}</label>
            <div class="ms-list" id="natList"></div>
          </div>
        </div></div>
    </div>
    <div class="ms-chips" id="natChips"></div>
    <div class="grid g-4" id="kpis" style="margin-bottom:16px"></div>
    <div class="card"><div class="card-title com-legenda"><h2>Orçado × Realizado por ano</h2><span class="muted" id="barSub"></span><span class="legenda" id="barLeg"></span></div><div id="bar" class="chart"></div></div>
    <div class="card" style="margin-top:16px"><div class="card-title"><h2>Comparativo Orçado × Realizado (mensal)</h2></div>
      <div id="dreMeasure" class="measure"></div>
      <div id="line" class="chart tall"></div></div>`;

  // ---- multi-select natureza (chips + limpar) ----
  const natList=document.getElementById('natList'), natBtn=document.getElementById('natBtn');
  const natPanel=document.getElementById('natPanel'), natAll=document.getElementById('natAll');
  const natChips=document.getElementById('natChips'), natTxt=natBtn.querySelector('.ms-txt');
  // naturezas que existem por (Modelo|Centro de Custo) — lista dinâmica
  const natByCombo={};
  for(const r of D.ytd.rows){const k=r[0]+'|'+r[1];(natByCombo[k]||(natByCombo[k]=new Set())).add(r[3]);}
  const validNats=()=>natByCombo[segVal('modelo')+'|'+segVal('cc')]||new Set();
  const cbByName={};
  function buildNatList(){
    const valid=validNats();
    natList.innerHTML=''; Object.keys(cbByName).forEach(k=>delete cbByName[k]);
    D.naturezas.forEach(n=>{
      if(!valid.has(n[0]))return;
      const lab=document.createElement('label');
      const cb=document.createElement('input'); cb.type='checkbox'; cb.value=n[0]; cb.checked=natSel.has(n[0]); cbByName[n[0]]=cb;
      const txt=document.createElement('span'); txt.className='ms-name'; txt.textContent=n[0];
      lab.appendChild(cb); lab.appendChild(txt);
      if(n[1]){const s=document.createElement('span');s.className='ms-sub';s.textContent='subtotal';lab.appendChild(s);}
      cb.addEventListener('change',()=>{ if(cb.checked)natSel.add(cb.value); else natSel.delete(cb.value); refreshNat(); });
      natList.appendChild(lab);
    });
  }
  buildNatList();
  function onComboChange(){
    const valid=validNats();
    [...natSel].forEach(n=>{ if(!valid.has(n))natSel.delete(n); });   // some naturezas some p/ novo combo
    document.getElementById('natSearch').value='';
    buildNatList(); refreshNat();   // natSel vazio => volta pro modo resultado (default)
  }
  function refreshNat(){
    natMode = natSel.size ? 'set' : 'result';
    natAll.checked = natSel.size===0;
    natTxt.textContent = natMode==='result' ? NAT_ALL : `${natSel.size} selecionada${natSel.size>1?'s':''}`;
    natChips.innerHTML='';
    [...natSel].forEach(name=>{
      const chip=document.createElement('span'); chip.className='chip-sel';
      const s=document.createElement('span'); s.textContent=name; s.title=name; chip.appendChild(s);
      const x=document.createElement('button'); x.type='button'; x.className='chip-x'; x.textContent='×'; x.title='remover';
      x.onclick=()=>{ natSel.delete(name); if(cbByName[name])cbByName[name].checked=false; refreshNat(); };
      chip.appendChild(x); natChips.appendChild(chip);
    });
    draw();
  }
  function clearNat(){ natSel.clear(); natList.querySelectorAll('input').forEach(c=>c.checked=false); refreshNat(); }
  natAll.addEventListener('change',()=>{ if(natAll.checked)clearNat(); else if(natSel.size===0)natAll.checked=true; });
  document.getElementById('natClear').onclick=clearNat;
  natBtn.onclick=()=>{natPanel.hidden=!natPanel.hidden;};
  document.getElementById('natSearch').addEventListener('input',e=>{
    const q=e.target.value.toLowerCase();
    natList.querySelectorAll('label').forEach(l=>{l.style.display=l.textContent.toLowerCase().includes(q)?'':'none';});
  });
  document.addEventListener('click',e=>{if(!document.getElementById('natMs').contains(e.target))natPanel.hidden=true;});

  const draw=()=>{
    clearCharts();
    const m=segVal('modelo'), cc=segVal('cc'), acc=document.getElementById('acc').value;
    const hasRes = natMode==='result' && comboHasResult(m,cc);   // FPG não tem linha de resultado -> cai p/ líquido
    const natOk = r => natMode==='set' ? natSel.has(r) : (hasRes ? resultRe.test(r) : leafSet.has(r));
    // barras (ytd): [modelo,cc,acumulado,natureza,ano,cenario,valor]
    const anos=D.anos, byAno={}; anos.forEach(a=>byAno[a]={'Orçado':0,'Realizado':0});
    for(const r of D.ytd.rows){
      if(r[0]!==m||r[1]!==cc)continue;
      if(r[2]!==acc)continue;                  // faixa única (Acumulado)
      if(!natOk(r[3]))continue;
      if(byAno[r[4]])byAno[r[4]][r[5]]+=r[6];
    }
    const orc=anos.map(a=>byAno[a]['Orçado']), rea=anos.map(a=>byAno[a]['Realizado']);
    const totO=orc.reduce((a,b)=>a+b,0), totR=rea.reduce((a,b)=>a+b,0), dev=totR-totO;
    const natDesc = natMode==='result'?(hasRes?'resultado após investimentos':'líquido'):(natSel.size===1?[...natSel][0]:`${natSel.size} naturezas`);
    const devPct = totO!==0 ? dev/Math.abs(totO)*100 : null;
    document.getElementById('barSub').textContent=`${m} · ${cc} · ${acc} · ${natDesc}`;
    document.getElementById('kpis').innerHTML=[
      ['Orçado (acum.)',fmt.mi(totO),fmt.rs(totO),''],
      ['Realizado (acum.)',fmt.mi(totR),fmt.rs(totR),''],
      ['Desvio (Real − Orç)',fmt.mi(dev),fmt.rs(dev),cls(dev)],
      ['Desvio %',fmt.pct(devPct),'',cls(devPct)],
    ].map(([l,v,s,c])=>`<div class="card kpi"><div class="label">${l}</div><div class="val ${c}">${v}</div><div class="delta">${s||'&nbsp;'}</div></div>`).join('');
    const barChart=mkChart(document.getElementById('bar'),Object.assign(baseOpt(),{
      legend:{show:false},grid:{left:64,right:24,top:22,bottom:30},
      tooltip:Object.assign(baseOpt().tooltip,{valueFormatter:v=>fmt.rs(v)}),
      xAxis:axis({type:'category',data:anos}),
      yAxis:axis({type:'value',axisLabel:{color:C.ink3,formatter:v=>(v/1e6).toFixed(0)+' Mi'}}),
      series:[
        {name:'Orçado',type:'bar',data:rotuloFora(orc),itemStyle:{color:C.teal,borderRadius:[3,3,0,0]},barMaxWidth:38,label:{show:true,color:C.ink3,formatter:p=>fmt.mi(p.value)}},
        {name:'Realizado',type:'bar',data:rotuloFora(rea),itemStyle:{color:C.orange,borderRadius:[3,3,0,0]},barMaxWidth:38,label:{show:true,color:C.ink3,formatter:p=>fmt.mi(p.value)}},
      ]
    }));
    legendaNoCabecalho(document.getElementById('barLeg'),barChart,[['Orçado',C.teal],['Realizado',C.orange]]);
    // linha (geral): [modelo,cc,natureza,data,orcado,realizado]
    const map=new Map();
    for(const r of D.geral.rows){
      if(r[0]!==m||r[1]!==cc)continue; if(!natOk(r[2]))continue;
      const k=r[3]; const o=map.get(k)||[0,0]; o[0]+=r[4]; o[1]+=r[5]; map.set(k,o);
    }
    const datas=[...map.keys()].sort();
    const gO=datas.map(d=>map.get(d)[0]), gR=datas.map(d=>map.get(d)[1]);
    const lineChart=mkChart(document.getElementById('line'),Object.assign(baseOpt(),{
      dataZoom:zoom(),
      tooltip:Object.assign(baseOpt().tooltip,{valueFormatter:v=>fmt.rs(v)}),
      xAxis:axis({type:'category',data:datas,boundaryGap:false,axisLabel:{color:C.ink3,formatter:fmt.mesano}}),
      yAxis:axis({type:'value',axisLabel:{color:C.ink3,formatter:v=>(v/1e6).toFixed(1)+' Mi'}}),
      series:[
        {name:'Orçado',type:'line',smooth:true,symbol:'none',data:gO,lineStyle:{color:C.teal,width:2},itemStyle:{color:C.teal}},
        {name:'Realizado',type:'line',smooth:true,symbol:'none',data:gR,lineStyle:{color:C.orange,width:2.2},itemStyle:{color:C.orange}},
      ]
    }));
    // BARRA = janela de tempo; CLIQUE+ARRASTA = mede recorte (não mexe no tempo)
    const dm=document.getElementById('dreMeasure');
    const vpct=(a0,a1)=>a0!==0?(a1-a0)/Math.abs(a0)*100:null;
    const nD=datas.length;
    const dmeasure=(lo,hi,label)=>{
      const dO=gO[hi]-gO[lo], dR=gR[hi]-gR[lo];
      dm.innerHTML=`${label} <b>${fmt.mesano(datas[lo])} → ${fmt.mesano(datas[hi])}</b>`
        +` · Orçado ${fmt.mi(gO[lo])} → ${fmt.mi(gO[hi])} <b class="${cls(dO)}">(${fmt.mi(dO)} · ${fmt.pct(vpct(gO[lo],gO[hi]))})</b>`
        +` · Realizado ${fmt.mi(gR[lo])} → ${fmt.mi(gR[hi])} <b class="${cls(dR)}">(${fmt.mi(dR)} · ${fmt.pct(vpct(gR[lo],gR[hi]))})</b>`
        +(label==='Janela'?' <span class="hint">· arraste p/ medir recorte</span>':'');
    };
    const dRange=(st,en)=>[Math.max(0,Math.floor(st/100*(nD-1))),Math.min(nD-1,Math.ceil(en/100*(nD-1)))];
    const dArea=(a,b)=>lineChart.setOption({series:[{markArea:{silent:true,itemStyle:{color:'rgba(255,164,0,.16)'},data:[[{xAxis:datas[Math.min(a,b)]},{xAxis:datas[Math.max(a,b)]}]]}},{}]});
    const dClear=()=>lineChart.setOption({series:[{markArea:{data:[]}},{}]});
    let dwLo,dwHi;
    const dApply=(st,en)=>{[dwLo,dwHi]=dRange(st,en);dmeasure(dwLo,dwHi,'Janela');dClear();};
    lineChart.on('dataZoom',()=>{const dz=lineChart.getOption().dataZoom[0];dApply(dz.start,dz.end);});
    dApply(0,100);
    const zr=lineChart.getZr(); let meas=false,si=null,drg=false;
    const idxAt=e=>{if(!lineChart.containPixel({gridIndex:0},[e.offsetX,e.offsetY]))return null;
      return Math.max(0,Math.min(nD-1,Math.round(lineChart.convertFromPixel({xAxisIndex:0},e.offsetX))));};
    zr.on('mousedown',e=>{const i=idxAt(e);if(i==null)return;meas=true;si=i;drg=false;});
    zr.on('mousemove',e=>{if(!meas)return;const j=idxAt(e);if(j==null||j===si)return;drg=true;dmeasure(Math.min(si,j),Math.max(si,j),'Recorte');dArea(si,j);});
    zr.on('mouseup',()=>{if(!meas)return;meas=false;if(!drg){dmeasure(dwLo,dwHi,'Janela');dClear();}});
  };
  bindSeg('modelo',onComboChange); bindSeg('cc',onComboChange);
  document.getElementById('acc').onchange=draw;
  draw();
}

/* ---- Fluxo de Caixa ---- */
/* Mesmo molde do DRE Orçado × Realizado, um fluxo de caixa por vez. Natureza é
   (aba, linha): o mesmo nome existe no Resumo e na aba de Receitas/Despesas, e
   somar os dois contaria a linha duas vezes. Valor com sinal (saída de caixa
   negativa) e acumulado do ano vêm prontos do ETL — o do saldo inclusive, que
   não é soma: Saldo Inicial de janeiro, Saldo Final do mês. */
let fcFora=null;   // um só "clique fora fecha o painel", não um por render
function renderFluxo(el){
  const D=window.FC_DATA;
  if(!D){el.innerHTML='<div class="empty">Dados não carregados. Rode <code>python tools/build_data.py fluxo</code>.</div>';return;}
  const NAT_ALL='Variação líquida';
  // linhas por fluxo, separadas uma vez: [fluxo,natureza,data,orc,rea,orcAcum,reaAcum]
  const porFluxo=D.fluxos.map(()=>[]);
  for(const r of D.rows.rows) porFluxo[r[0]].push(r);
  // null = cenário que a planilha não traz (Orçado de despesa do FO em 2020);
  // linha ausente = zero
  const soma=(a,b)=>a==null?b:b==null?a:a+b;
  // fluxo pequeno em Mi vira "0,03 Mi" em tudo
  const curto=v=>v==null?'—':Math.abs(v)>=1e6?fmt.mi(v):(v/1e3).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' mil';
  const eixo=vals=>{const m=Math.max(0,...vals.filter(v=>v!=null).map(Math.abs));
    return m>=1e6?v=>(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' Mi'
                 :v=>(v/1e3).toLocaleString('pt-BR',{maximumFractionDigits:0})+' mil';};
  const rs=v=>v==null?'':fmt.rs(v);
  const semNum=s=>s.replace(/^\d+\s/,'');
  const ops=[...new Set(D.fluxos.map(f=>f.op))];
  let fi=0;
  const natSel=new Set();           // índices em D.naturezas[fi]; vazio = Variação líquida
  el.innerHTML=`
    <div class="toolbar">
      <div class="field"><label>Fluxo de Caixa</label>
        <select id="fcFluxo">${ops.map(op=>`<optgroup label="${op}">${D.fluxos.map((f,i)=>f.op===op?`<option value="${i}">${f.nome}</option>`:'').join('')}</optgroup>`).join('')}</select></div>
      <div class="field"><label>Acumulado</label>
        <select id="fcAcc">${D.acumulados.map((a,i)=>`<option value="${i+1}">${a}</option>`).join('')}</select></div>
      <div class="field" style="flex:1;min-width:260px"><label>Natureza</label>
        <div class="ms" id="fcNatMs">
          <button type="button" class="ms-btn" id="fcNatBtn"><span class="ms-txt">${NAT_ALL}</span></button>
          <div class="ms-panel" id="fcNatPanel" hidden>
            <div class="ms-head">
              <input type="search" class="ms-search" id="fcNatSearch" placeholder="buscar natureza…">
              <button type="button" class="ms-clear" id="fcNatClear">Limpar</button>
            </div>
            <label class="ms-all"><input type="checkbox" id="fcNatAll" checked> ${NAT_ALL}</label>
            <div class="ms-list" id="fcNatList"></div>
          </div>
        </div></div>
    </div>
    <div class="ms-chips" id="fcNatChips"></div>
    <div class="grid g-4" id="fcKpis" style="margin-bottom:16px"></div>
    <div class="card"><div class="card-title com-legenda"><h2>Orçado × Realizado por ano</h2><span class="muted" id="fcBarSub"></span><span class="legenda" id="fcBarLeg"></span></div><div id="fcBar" class="chart"></div></div>
    <div class="card" style="margin-top:16px"><div class="card-title"><h2>Comparativo Orçado × Realizado (mensal)</h2></div>
      <div id="fcMeasure" class="measure"></div>
      <div id="fcLine" class="chart tall"></div></div>`;

  const fluxoEl=document.getElementById('fcFluxo'), accEl=document.getElementById('fcAcc');
  // Acumulado padrão = mês do último fechamento (a planilha traz o ano inteiro)
  accEl.value=String(+D.fluxos[fi].ref.slice(5,7));

  // ---- multi-select natureza (chips + limpar), como no DRE ----
  const natList=document.getElementById('fcNatList'), natBtn=document.getElementById('fcNatBtn');
  const natPanel=document.getElementById('fcNatPanel'), natAll=document.getElementById('fcNatAll');
  const natChips=document.getElementById('fcNatChips'), natTxt=natBtn.querySelector('.ms-txt');
  const rotulo=n=>`${n[0]} · ${D.abas[n[1]]}`;
  const cbs=[];
  function buildNatList(){
    natList.innerHTML=''; cbs.length=0;
    D.naturezas[fi].forEach((n,i)=>{
      const lab=document.createElement('label');
      const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=natSel.has(i); cbs[i]=cb;
      const txt=document.createElement('span'); txt.className='ms-name'; txt.textContent=n[0];
      const s=document.createElement('span'); s.className='ms-sub'; s.textContent=D.abas[n[1]]+(n[1]&&n[2]?' · subtotal':'');
      lab.appendChild(cb); lab.appendChild(txt); lab.appendChild(s);
      cb.addEventListener('change',()=>{ if(cb.checked)natSel.add(i); else natSel.delete(i); refreshNat(); });
      natList.appendChild(lab);
    });
  }
  function refreshNat(){
    natAll.checked=natSel.size===0;
    natTxt.textContent=natSel.size?`${natSel.size} selecionada${natSel.size>1?'s':''}`:NAT_ALL;
    natChips.innerHTML='';
    [...natSel].forEach(i=>{
      const n=D.naturezas[fi][i];
      const chip=document.createElement('span'); chip.className='chip-sel';
      const s=document.createElement('span'); s.textContent=rotulo(n); s.title=rotulo(n); chip.appendChild(s);
      const x=document.createElement('button'); x.type='button'; x.className='chip-x'; x.textContent='×'; x.title='remover';
      x.onclick=()=>{ natSel.delete(i); if(cbs[i])cbs[i].checked=false; refreshNat(); };
      chip.appendChild(x); natChips.appendChild(chip);
    });
    draw();
  }
  function clearNat(){ natSel.clear(); natList.querySelectorAll('input').forEach(c=>c.checked=false); refreshNat(); }
  // Troca de fluxo: índice é por fluxo, então a seleção passa pelo nome (sem o
  // número de ordem, que muda de um fluxo pro outro). O que não existe no novo some.
  function onFluxoChange(){
    const antes=new Set([...natSel].map(i=>{const n=D.naturezas[fi][i];return n[1]+'|'+semNum(n[0]);}));
    fi=+fluxoEl.value; natSel.clear();
    D.naturezas[fi].forEach((n,i)=>{ if(antes.has(n[1]+'|'+semNum(n[0])))natSel.add(i); });
    document.getElementById('fcNatSearch').value='';
    buildNatList(); refreshNat();
  }
  natAll.addEventListener('change',()=>{ if(natAll.checked)clearNat(); else if(natSel.size===0)natAll.checked=true; });
  document.getElementById('fcNatClear').onclick=clearNat;
  natBtn.onclick=()=>{natPanel.hidden=!natPanel.hidden;};
  document.getElementById('fcNatSearch').addEventListener('input',e=>{
    const q=e.target.value.toLowerCase();
    natList.querySelectorAll('label').forEach(l=>{l.style.display=l.textContent.toLowerCase().includes(q)?'':'none';});
  });
  if(fcFora) document.removeEventListener('click',fcFora);
  fcFora=e=>{const ms=document.getElementById('fcNatMs'); if(ms&&!ms.contains(e.target))natPanel.hidden=true;};
  document.addEventListener('click',fcFora);

  const draw=()=>{
    clearCharts();
    const f=D.fluxos[fi], nats=D.naturezas[fi], rows=porFluxo[fi], mes=+accEl.value;
    const sel=natSel.size?natSel:new Set([f.vl]);
    // barras: acumulado do ano até o mês da faixa, por natureza
    const anos=[...new Set(rows.map(r=>+r[2].slice(0,4)))].sort((a,b)=>a-b);
    const porNat={};                               // natureza -> {ano: [orcAcum, reaAcum]}
    for(const r of rows){
      if(!sel.has(r[1])||+r[2].slice(5,7)!==mes)continue;
      (porNat[r[1]]||(porNat[r[1]]={}))[+r[2].slice(0,4)]=[r[5],r[6]];
    }
    const val=(n,a,k)=>{const x=porNat[n]&&porNat[n][a];return x?x[k]:0;};
    const barra=k=>anos.map(a=>[...sel].reduce((t,n)=>soma(t,val(n,a,k)),null));
    const orc=barra(0), rea=barra(1);
    // KPIs = período das barras, só nos anos com os dois cenários (senão o
    // desvio compara sete anos de realizado com seis de orçado). Saldo não se
    // soma entre anos: o Inicial é o do primeiro ano, o Final o do último.
    const anosK=anos.filter((a,i)=>orc[i]!=null&&rea[i]!=null);
    const tot=k=>[...sel].reduce((t,n)=>{
      const tipo=nats[n][3];
      const v=!anosK.length?null:tipo==='ini'?val(n,anosK[0],k):tipo==='fim'?val(n,anosK[anosK.length-1],k)
        :anosK.reduce((s,a)=>soma(s,val(n,a,k)),null);
      return soma(t,v);},null);
    const totO=tot(0), totR=tot(1), dev=totO==null||totR==null?null:totR-totO;
    const devPct=dev!=null&&totO!==0?dev/Math.abs(totO)*100:null;
    const natDesc=natSel.size===0?'variação líquida':natSel.size===1?rotulo(nats[[...natSel][0]]):`${natSel.size} naturezas`;
    document.getElementById('fcBarSub').textContent=`${f.nome} · ${D.acumulados[mes-1]} · ${natDesc}`;
    document.getElementById('fcKpis').innerHTML=[
      ['Orçado (acum.)',curto(totO),rs(totO),''],
      ['Realizado (acum.)',curto(totR),rs(totR),''],
      ['Desvio (Real − Orç)',curto(dev),rs(dev),cls(dev)],
      ['Desvio %',fmt.pct(devPct),'',cls(devPct)],
    ].map(([l,v,s,c])=>`<div class="card kpi"><div class="label">${l}</div><div class="val ${c}">${v}</div><div class="delta">${s||'&nbsp;'}</div></div>`).join('');
    const lbl={show:true,color:C.ink3,formatter:p=>p.value==null?'':curto(p.value)};
    const fcBarChart=mkChart(document.getElementById('fcBar'),Object.assign(baseOpt(),{
      legend:{show:false},grid:{left:64,right:24,top:22,bottom:30},
      tooltip:Object.assign(baseOpt().tooltip,{valueFormatter:v=>v==null?'—':fmt.rs(v)}),
      xAxis:axis({type:'category',data:anos}),
      yAxis:axis({type:'value',axisLabel:{color:C.ink3,formatter:eixo(orc.concat(rea))}}),
      series:[
        {name:'Orçado',type:'bar',data:rotuloFora(orc),itemStyle:{color:C.teal,borderRadius:[3,3,0,0]},barMaxWidth:38,label:lbl},
        {name:'Realizado',type:'bar',data:rotuloFora(rea),itemStyle:{color:C.orange,borderRadius:[3,3,0,0]},barMaxWidth:38,label:lbl},
      ]
    }));
    legendaNoCabecalho(document.getElementById('fcBarLeg'),fcBarChart,[['Orçado',C.teal],['Realizado',C.orange]]);
    // linha: valor do mês. Realizado para no último fechamento — depois dele a
    // planilha traz zero, e a linha despencaria como se o caixa tivesse zerado.
    const datas=[...new Set(rows.map(r=>r[2]))].sort(), ix=new Map(datas.map((d,i)=>[d,i]));
    const gO=new Array(datas.length).fill(undefined), gR=new Array(datas.length).fill(undefined);
    for(const r of rows){
      if(!sel.has(r[1]))continue;
      const i=ix.get(r[2]); gO[i]=soma(gO[i]??null,r[3]); gR[i]=soma(gR[i]??null,r[4]);
    }
    for(let i=0;i<datas.length;i++){
      gO[i]=gO[i]===undefined?0:gO[i];
      gR[i]=datas[i]>f.ref?null:gR[i]===undefined?0:gR[i];
    }
    const lineChart=mkChart(document.getElementById('fcLine'),Object.assign(baseOpt(),{
      dataZoom:zoom(),
      tooltip:Object.assign(baseOpt().tooltip,{valueFormatter:v=>v==null?'—':fmt.rs(v)}),
      xAxis:axis({type:'category',data:datas,boundaryGap:false,axisLabel:{color:C.ink3,formatter:fmt.mesano}}),
      yAxis:axis({type:'value',axisLabel:{color:C.ink3,formatter:eixo(gO.concat(gR))}}),
      series:[
        {name:'Orçado',type:'line',smooth:true,symbol:'none',data:gO,lineStyle:{color:C.teal,width:2},itemStyle:{color:C.teal}},
        {name:'Realizado',type:'line',smooth:true,symbol:'none',data:gR,lineStyle:{color:C.orange,width:2.2},itemStyle:{color:C.orange}},
      ]
    }));
    // BARRA = janela de tempo; CLIQUE+ARRASTA = mede recorte (não mexe no tempo)
    const dm=document.getElementById('fcMeasure');
    const vpct=(a0,a1)=>a0!=null&&a1!=null&&a0!==0?(a1-a0)/Math.abs(a0)*100:null;
    const nD=datas.length;
    // ponta com dado dentro da janela: o Realizado acaba no fechamento e o
    // Orçado do FO não existe em 2020
    const trecho=(nome,arr,lo,hi)=>{
      while(lo<hi&&arr[lo]==null)lo++;
      while(hi>lo&&arr[hi]==null)hi--;
      if(arr[lo]==null||arr[hi]==null)return ` · ${nome} —`;
      const d=arr[hi]-arr[lo];
      return ` · ${nome} ${curto(arr[lo])} → ${curto(arr[hi])} <b class="${cls(d)}">(${curto(d)} · ${fmt.pct(vpct(arr[lo],arr[hi]))})</b>`;
    };
    const dmeasure=(lo,hi,label)=>{
      dm.innerHTML=`${label} <b>${fmt.mesano(datas[lo])} → ${fmt.mesano(datas[hi])}</b>`
        +trecho('Orçado',gO,lo,hi)+trecho('Realizado',gR,lo,hi)
        +(label==='Janela'?' <span class="hint">· arraste p/ medir recorte</span>':'');
    };
    const dRange=(st,en)=>[Math.max(0,Math.floor(st/100*(nD-1))),Math.min(nD-1,Math.ceil(en/100*(nD-1)))];
    const dArea=(a,b)=>lineChart.setOption({series:[{markArea:{silent:true,itemStyle:{color:'rgba(255,164,0,.16)'},data:[[{xAxis:datas[Math.min(a,b)]},{xAxis:datas[Math.max(a,b)]}]]}},{}]});
    const dClear=()=>lineChart.setOption({series:[{markArea:{data:[]}},{}]});
    let dwLo,dwHi;
    const dApply=(st,en)=>{[dwLo,dwHi]=dRange(st,en);dmeasure(dwLo,dwHi,'Janela');dClear();};
    lineChart.on('dataZoom',()=>{const dz=lineChart.getOption().dataZoom[0];dApply(dz.start,dz.end);});
    dApply(0,100);
    const zr=lineChart.getZr(); let meas=false,si=null,drg=false;
    const idxAt=e=>{if(!lineChart.containPixel({gridIndex:0},[e.offsetX,e.offsetY]))return null;
      return Math.max(0,Math.min(nD-1,Math.round(lineChart.convertFromPixel({xAxisIndex:0},e.offsetX))));};
    zr.on('mousedown',e=>{const i=idxAt(e);if(i==null)return;meas=true;si=i;drg=false;});
    zr.on('mousemove',e=>{if(!meas)return;const j=idxAt(e);if(j==null||j===si)return;drg=true;dmeasure(Math.min(si,j),Math.max(si,j),'Recorte');dArea(si,j);});
    zr.on('mouseup',()=>{if(!meas)return;meas=false;if(!drg){dmeasure(dwLo,dwHi,'Janela');dClear();}});
  };
  buildNatList();
  fluxoEl.onchange=onFluxoChange;
  accEl.onchange=draw;
  draw();
}

/* ---- Inadimplência (dashboard real re-skin Luxor, via iframe) ----
   Em produção o HTML vem do bucket privado e entra por `srcdoc` — tem PII, então
   nunca vira arquivo público. srcdoc (e não blob) porque o iframe precisa herdar
   a base do hub: o dashboard carrega /assets/vendor/chart.umd.min.js, e numa URL
   blob (caminho opaco) esse caminho não resolve. Offline usa o build local. */
function renderInad(el){
  el.classList.add('flush');
  const html=window.HUB&&window.HUB.inadHtml;
  if(!html){
    el.innerHTML=`<iframe class="embed" src="assets/inadimplencia/dashboard.html" title="Dashboard de Inadimplência"></iframe>`;
    return;
  }
  const f=document.createElement('iframe');
  f.className='embed'; f.title='Dashboard de Inadimplência'; f.srcdoc=html;
  el.appendChild(f);
}

/* ---- Vendas HPG (dashboard do LxVendasVsValor re-skin Luxor, via iframe) ----
   Mesmo esquema da inadimplência: tem nome de cliente na tabela de detalhe, então
   em produção vem do bucket privado por `srcdoc` e nunca é arquivo público.
   Offline (file://) usa o build local. */
function renderVendas(el){
  el.classList.add('flush');
  const html=window.HUB&&window.HUB.vendasHtml;
  if(!html){
    el.innerHTML=`<iframe class="embed" src="assets/vendas/dashboard.html" title="Controle de Vendas HPG"></iframe>`;
    return;
  }
  const f=document.createElement('iframe');
  f.className='embed'; f.title='Controle de Vendas HPG'; f.srcdoc=html;
  el.appendChild(f);
}

/* ---- Projetos (app real controle-de-projetos, via iframe) ---- */
function renderProjetos(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/projetos/index.html" title="Controle de Projetos"></iframe>`;
}

/* ---- Saldo Bancário (app com escrita, mesmo padrão do Projetos) ----
   Os títulos a pagar vêm do bucket (publicados pelo ETL semanal); o saldo de cada conta
   é digitado aqui e gravado em app_state. Por isso é iframe com src local, e não srcdoc
   com HTML do bucket: a página precisa gravar, não só mostrar. */
function renderSaldoBancario(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/saldo_bancario/index.html" title="Saldo Bancário"></iframe>`;
}

/* ---- Controle de Pagamentos (mesmo padrão) ----
   O resultado do batimento vem do bucket; o cadastro de fornecedores fixos é mantido
   na própria tela e gravado em app_state. Por isso iframe com src local, e não srcdoc
   com HTML do bucket: a página precisa gravar, não só mostrar. */
function renderControlePagamentos(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/controle_pagamentos/index.html" title="Controle de Pagamentos"></iframe>`;
}

/* ---- Fluxo de Caixa Tarituba (mesmo padrão) ----
   O painel vem do bucket (publicado pelo Azure toda segunda e pelo "Atualizar agora"), e
   a página tem o botão que cria o card do Trello — um pedido autenticado pela Edge
   Function `reprocessar`. Por isso iframe com src local, e não srcdoc com HTML do bucket:
   a página precisa da sessão para pedir, não só para mostrar. */
function renderTarituba(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/tarituba/index.html" title="Fluxo de Caixa — Tarituba"></iframe>`;
}

/* ---- Fluxo de Caixa Shiva (mesmo padrão do Tarituba, sem o card do Trello) ----
   Iframe com src local pelo mesmo motivo: o "Atualizar agora" e o cadastro de naturezas
   precisam da sessão. */
function renderShiva(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/shiva/index.html" title="Fluxo de Caixa — Shiva"></iframe>`;
}

/* ---- Fluxo de Caixa Passivo Hoteleiro (igual ao Shiva: sem o card do Trello) ---- */
function renderPassivo(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/passivo/index.html" title="Fluxo de Caixa — Passivo Hoteleiro"></iframe>`;
}

/* ---- Fluxo de Caixa FPG (igual ao Passivo: sem o card do Trello; com as movimentações
   manuais, gravadas pelo iframe em app_state 'fpg_manuais') ---- */
function renderFpg(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/fpg/index.html" title="Fluxo de Caixa — FPG"></iframe>`;
}

/* ---- Fluxo de Caixa Condomínio HPG (igual à FPG: sem card; movimentações manuais em
   app_state 'hpg_manuais') ---- */
function renderHpg(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/hpg/index.html" title="Fluxo de Caixa — Condomínio HPG"></iframe>`;
}

/* ---- Fluxo de Caixa Family Office (igual ao HPG: sem card; cadastro em app_state 'fo' e
   movimentações manuais em 'fo_manuais'). Três empresas do Bimer; o ramo tem salário e
   pró-labore de sócios, então o acesso (hub_can('fo')) é dado a dedo. ---- */
function renderFo(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/fo/index.html" title="Fluxo de Caixa — Family Office"></iframe>`;
}

/* ---- Notas de Débito (11/2026) ----
   Substitui o `/notas-debito enviar` do Slack: o iframe lê o lote do mês e os PDFs do bucket
   (notas_debito.*), pede ao abrir a conferência das planilhas no Drive e manda os e-mails
   marcados pela ação `enviar` do reprocessar. Acesso: hub_can('notas_debito'). */
function renderNotasDebito(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/notas_debito/index.html" title="Notas de Débito"></iframe>`;
}

/* ---- Descontos SulAmérica (11/2026) ----
   Substitui o `/descontos-sulamerica enviar` do Slack: o iframe lê do bucket a aba do mês
   da Tabela de Descontos (descontos_sulamerica.*), o desenho das abas como no Excel e os
   anexos; pede ao abrir a releitura da planilha no Drive e manda o e-mail pelas ações
   `enviar`/`reenviar` do reprocessar. Acesso: hub_can('descontos_sulamerica'). */
function renderDescontosSulamerica(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/descontos_sulamerica/index.html" title="Descontos SulAmérica"></iframe>`;
}

/* ---- Kanban Planejamento, Controle e Concierge (mesmo padrão) ----
   O board que vivia no Trello. Lê e grava as tabelas kanban_* e o bucket `kanban`
   (sql/hub_schema.sql, seção 8) com a sessão do hub — por isso iframe com src local,
   e não srcdoc com HTML do bucket. */
function renderKanban(el, params){
  el.classList.add('flush');
  // link direto de um card (#/kanban?card=<uuid>): vai para o iframe, que abre o card
  const card=params && params.get('card');
  const alvo=card && /^[0-9a-f-]{36}$/i.test(card) ? '#card='+card : '';
  // allow="fullscreen": o botão "Tela cheia" do board põe só o iframe na tela inteira
  el.innerHTML=`<iframe class="embed" src="assets/kanban/index.html${alvo}" title="Kanban Planejamento, Controle e Concierge" allow="fullscreen" allowfullscreen></iframe>`;
}

/* ---- Senhas P&C (mesmo padrão do Kanban) ----
   O board "Listagem de Senhas P&C" do Trello. Tabelas senhas_* e bucket `senhas`
   (sql/hub_schema.sql, seção 10), tudo cifrado: a senha mestra é pedida dentro do
   iframe e a chave só vive lá. */
function renderSenhas(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/senhas/index.html" title="Senhas P&C"></iframe>`;
}

/* ---- Jurídico e Societário ----
   Chat com o bot das estruturas societárias + organogramas, empresas e investidores.
   O iframe fala direto com o bot (assets/societario/config.js), que confere a sessão
   do hub e hub_can('societario') a cada pedido. Nada vem do bucket. */
function renderSocietario(el){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/societario/index.html" title="Jurídico e Societário"></iframe>`;
}

/* ---- Comitê de Resultados FO e Board (os decks que saíram do Power BI) ----
   Uma página só (assets/apresentacoes/) para os dois, escolhida por ?deck=. Iframe com
   src local pelo mesmo motivo do Tarituba: o "Atualizar agora" precisa da sessão. Cada
   deck é uma aba com permissão própria — dá para liberar só o Board para alguém. */
function renderApresentacao(el, deck, titulo){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/apresentacoes/index.html?deck=${deck}" title="${titulo}" allowfullscreen></iframe>`;
}

/* ---- Manuais (pasta "Manuais") ----
   Uma página só (assets/manuais/) para todos, escolhida por ?manual=. Iframe com src local:
   quem é editor grava a seção e envia print com a sessão do hub, não só lê. */
function renderManual(el, manual, titulo){
  el.classList.add('flush');
  el.innerHTML=`<iframe class="embed" src="assets/manuais/index.html?manual=${manual}" title="${titulo}"></iframe>`;
}

/* ---- sidebar: desktop colapsa pra ícone, mobile vira drawer ----
   Mesmo botão (#collapseBtn), comportamento diferente por breakpoint: em
   ≤760px a sidebar sai do grid (CSS) e vira overlay fixo, então "colapsar" não
   faz sentido — o botão abre/fecha o drawer por cima do conteúdo, com um scrim
   pra fechar tocando fora e fechamento automático ao navegar. */
(function collapse(){
  const btn=document.getElementById('collapseBtn'), app=document.querySelector('.app');
  const mq=window.matchMedia('(max-width:760px)');
  const scrim=document.createElement('div');
  scrim.className='nav-scrim';
  app.appendChild(scrim);
  const closeDrawer=()=>{app.classList.remove('nav-open');document.body.style.overflow='';};
  const openDrawer=()=>{app.classList.add('nav-open');document.body.style.overflow='hidden';};
  const collapsedSalvo=()=>localStorage.getItem('pc-collapsed')==='1';
  if(!mq.matches && collapsedSalvo())app.classList.add('collapsed');
  btn.onclick=()=>{
    if(mq.matches){
      app.classList.contains('nav-open')?closeDrawer():openDrawer();
    }else{
      app.classList.toggle('collapsed');
      localStorage.setItem('pc-collapsed',app.classList.contains('collapsed')?'1':'0');
    }
    charts.forEach(c=>c.resize());
  };
  scrim.onclick=closeDrawer;
  document.getElementById('navCloseBtn').onclick=closeDrawer;
  // #nav é recriado a cada buildNav() — delegação no container pega os links novos também
  document.getElementById('nav').addEventListener('click',e=>{if(e.target.closest('a'))closeDrawer();});
  // atravessar o breakpoint (girar o celular, redimensionar janela) tem de sair
  // do estado do modo anterior: drawer aberto não pode sobreviver virando desktop
  mq.addEventListener('change',e=>{
    closeDrawer();
    app.classList.toggle('collapsed',!e.matches && collapsedSalvo());
  });
})();

/* Foto do Slack no avatar do topo (tabela hub_fotos, seção 9 do sql/hub_schema.sql;
   quem preenche é o pc_hub_fotos na Azure). Enfeite: sem foto, sem tabela ou com a
   imagem quebrada, ficam as iniciais. Por DOM, não innerHTML: a URL vem do banco. */
async function fotoNoAvatar(email){
  try{
    const sb=window.HUB && window.HUB.sb; if(!sb) return;
    const {data,error}=await sb.from('hub_fotos').select('foto_url').eq('email',email).maybeSingle();
    if(error || !data || !/^https:\/\//.test(data.foto_url||'')) return;
    const el=document.getElementById('userAvatar'), img=new Image();
    img.alt=''; img.referrerPolicy='no-referrer';
    img.onload=()=>{ el.textContent=''; el.appendChild(img); el.classList.add('com-foto'); };
    img.src=data.foto_url;
  }catch(e){ /* fica com as iniciais */ }
}

/* ---- boot: chamado pelo porteiro (assets/auth.js) depois da sessão ---- */
let booted=false;
window.hubBoot=function(){
  document.body.classList.add('hub-ready');
  if(booted){ buildNav(); router(); return; }
  booted=true;
  const chip=document.getElementById('userChip'), out=document.getElementById('signOut');
  if(window.HUB && window.HUB.email){
    const nome=window.HUB.nome || window.HUB.email.split('@')[0];
    document.getElementById('userName').textContent=nome;
    document.getElementById('userAvatar').textContent=
      nome.split(/[\s.]+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
    chip.hidden=false; out.hidden=false; out.onclick=window.hubSignOut;
    fotoNoAvatar(window.HUB.email);
  }
  buildNav();
  window.addEventListener('hashchange',router);
  router();
};

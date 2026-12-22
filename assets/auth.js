/* Luxor P&C Hub — porteiro da casca.
   Ordem: sessão Supabase -> allowlist + permissões -> baixa os snapshots do
   bucket privado -> só então o app.js monta o hub (window.hubBoot).

   A aba Projetos roda em iframe do MESMO origin, então reaproveita a sessão
   gravada no localStorage — não pede login de novo.

   file:// (demo local) pula tudo: usa os assets/data/*.js do build local. */
'use strict';

window.HUB = { sb:null, email:null, role:null, dashboards:[], offline:false };

const HUB_OFFLINE = location.protocol === 'file:';
// Cada dashboard e o que ele precisa buscar no bucket privado.
//   json  -> vira window.<nome>      blob -> vira window.HUB.<nome> (URL p/ iframe)
//   null  -> não usa snapshot (Projetos lê direto do Postgres)
// O nome do arquivo importa: a policy do bucket usa o prefixo antes do ponto
// pra decidir quem pode baixar (ver sql/hub_schema.sql).
const HUB_DATASETS = {
  indicadores:   { file:'indicadores.json',   json:'IND_DATA'    },
  dre:           { file:'dre.json',           json:'DRE_DATA'    },
  fluxo:         { file:'fluxo.json',         json:'FC_DATA'     },
  inadimplencia: { file:'inadimplencia.html', html:'inadHtml'    },
  vendas:        { file:'vendas.html',        html:'vendasHtml'  },
  projetos:      null,
  // o painel baixa o snapshot do bucket por conta própria, dentro do iframe,
  // porque precisa recarregar depois de gravar o formulário
  saldo_bancario: null, controle_pagamentos: null,
  // idem: relê o snapshot depois do "Atualizar agora" e o status do card do Trello
  tarituba: null,
  // idem (sem card): relê o snapshot depois do "Atualizar agora"
  shiva: null,
  // idem (sem card)
  passivo: null,
  // idem (sem card); o cadastro e as movimentações manuais são app_state, lidos no iframe
  fpg: null,
  // idem (igual à FPG)
  hpg: null,
  // idem (igual ao HPG)
  fo: null,
  // idem: lote do mês, PDFs (notas_debito.*.pdf) e o carimbo do envio, baixados no iframe
  notas_debito: null,
  // idem: tabela do mês, desenho das abas, anexos e o carimbo do envio, baixados no iframe
  descontos_sulamerica: null,
  // tabelas kanban_* (ver sql/hub_schema.sql, seção 8), lidas e gravadas pelo iframe
  kanban: null,
  // tabelas senhas_* (seção 10), cifradas; a senha mestra é pedida no iframe
  senhas: null,
  // chat, organogramas e quadro societário vêm do bot (assets/societario/so_app.js)
  societario: null,
  // decks do Comitê FO e do Board (ex-Power BI): o iframe baixa <deck>.json e relê
  // depois do "Atualizar agora" (assets/apresentacoes/ap_fonte.js)
  comite_fo: null, board_fo: null,
  // carta trimestral: o deck vem do bucket e os textos de app_state ('carta'), no iframe
  carta: null,
  // manuais de processo: texto em app_state (<manual>) e prints no bucket `manuais`, no iframe
  manual_backoffice: null,
};

/* Erro devolvido pelo GoTrue vem na URL (hash no fluxo implícito, query no PKCE)
   e o supabase-js limpa isso na inicialização. Capturar AGORA, antes disso,
   senão o link falho vira "voltou pro login e não disse nada". */
const HUB_URL_ERR = (function(){
  const p = new URLSearchParams(location.hash.replace(/^#/,''));
  const q = new URLSearchParams(location.search);
  const code = p.get('error_code') || q.get('error_code');
  const desc = p.get('error_description') || q.get('error_description')
            || p.get('error') || q.get('error');
  if(!code && !desc) return null;
  return { code, desc: (desc||'').replace(/\+/g,' ') };
})();

/* Token no hash = fluxo implícito, que é o que o `admin/generate_link` produz.
   O supabase-js com flowType:'pkce' RECUSA esse formato ("Not a valid PKCE flow
   url") e joga o token fora. Manter PKCE (melhor: o token não passa pela URL no
   login por e-mail) e tratar o implícito na mão, só nesse caso. */
const HUB_URL_TOKENS = (function(){
  const p = new URLSearchParams(location.hash.replace(/^#/,''));
  const at = p.get('access_token'), rt = p.get('refresh_token');
  return at && rt ? { access_token: at, refresh_token: rt } : null;
})();

const HUB_TRAD = {
  otp_expired:      'Link expirado ou já usado. Peça um novo — cada link vale uma vez só.',
  access_denied:    'Link inválido ou já usado. Peça um novo.',
  server_error:     'O Supabase recusou o login. Confira Site URL e Redirect URLs.',
  validation_failed:'A URL de retorno não está liberada no Supabase (Redirect URLs).',
};

/* ---------- overlay de login ---------- */
function gateEl(){
  let o = document.getElementById('hub-gate');
  if(o) return o;
  o = document.createElement('div');
  o.id = 'hub-gate';
  o.innerHTML =
    '<div class="gate-box">'+
      '<img src="assets/luxor-logo.png" alt="Luxor" height="34">'+
      '<h2>Planejamento &amp; Controle</h2>'+
      '<p>Entre com seu e-mail corporativo. Enviamos um link de acesso.</p>'+
      '<input id="gate-email" type="email" placeholder="voce@luxor.com.br" autocomplete="email">'+
      '<button id="gate-send" type="button">Enviar link</button>'+
      '<button id="gate-retry" type="button" style="display:none">Tentar de novo</button>'+
      '<div id="gate-msg"></div>'+
    '</div>';
  document.body.appendChild(o);
  o.querySelector('#gate-send').addEventListener('click', sendLink);
  o.querySelector('#gate-retry').addEventListener('click', ()=>location.reload());
  o.querySelector('#gate-email').addEventListener('keydown', e=>{ if(e.key==='Enter') sendLink(); });
  return o;
}
/* `retry` é o caso em que a sessão salva CONTINUA boa e só o servidor não
   respondeu: mostrar o formulário ali faria a pessoa pedir link novo sem
   precisar de nenhum. */
function showGate(msg, showForm, retry){
  const o = gateEl();
  o.style.display = 'flex';
  o.querySelector('#gate-retry').style.display = retry ? '' : 'none';
  // Erro que veio no link tem prioridade sobre a mensagem padrão: é a única
  // pista de por que o login não fechou.
  if(!msg && HUB_URL_ERR){
    msg = HUB_TRAD[HUB_URL_ERR.code] || HUB_URL_ERR.desc || 'Falha no link de acesso.';
    console.warn('[hub] erro no link:', HUB_URL_ERR.code, '—', HUB_URL_ERR.desc);
  }
  o.querySelector('#gate-msg').textContent = msg || '';
  const hide = showForm === false;
  o.querySelector('#gate-email').style.display = hide ? 'none' : '';
  o.querySelector('#gate-send').style.display  = hide ? 'none' : '';
}
function hideGate(){ const o=document.getElementById('hub-gate'); if(o) o.style.display='none'; }

/* Link direto (ex.: card do Kanban vindo do aviso no Slack) aberto sem sessão: o
   e-mail de acesso volta para a raiz do site e o destino se perderia. Guarda o
   destino antes do login e devolve depois — vale por 1 hora, e só se o endereço de
   volta não trouxer outro destino. */
function guardarDestino(){
  try {
    if(/^#\/[a-z_]+/.test(location.hash))
      localStorage.setItem('hub.destino', JSON.stringify({ h: location.hash, t: Date.now() }));
  } catch(e) { /* sem storage: o link só não sobrevive ao login */ }
}
function restaurarDestino(){
  try {
    const d = JSON.parse(localStorage.getItem('hub.destino') || 'null');
    localStorage.removeItem('hub.destino');
    if(d && Date.now() - d.t < 3600e3 && /^#\/[a-z_]+/.test(d.h) && (!location.hash || location.hash === '#'))
      history.replaceState(history.state, '', location.pathname + location.search + d.h);
  } catch(e) {}
}

function sendLink(){
  const email = (document.getElementById('gate-email').value||'').trim().toLowerCase();
  const msg = document.getElementById('gate-msg');
  if(!/^[^@\s]+@luxor\.com\.br$/.test(email)){ msg.textContent='Use um e-mail @luxor.com.br.'; return; }
  msg.textContent = 'Enviando...';
  // shouldCreateUser:false — o hub é invite-only; magic-link não cria conta.
  // A resposta é a MESMA pra e-mail liberado e não liberado: o site é público,
  // então não pode servir de oráculo pra descobrir quem tem conta na Luxor.
  // Quem não está na allowlist descobre depois de autenticar, não antes.
  window.HUB.sb.auth.signInWithOtp({ email, options:{ shouldCreateUser:false,
                                                      emailRedirectTo: location.origin + '/' } })
    .then(r => {
      const e = r.error;
      // Rate limit é do projeto inteiro, não diz nada sobre este e-mail —
      // pode aparecer sem virar oráculo, e evita a pessoa clicar 10x achando
      // que travou.
      if(e && (e.status === 429 || /rate limit/i.test(e.message))){
        msg.textContent = 'Muitos envios agora há pouco. Tente de novo em alguns minutos.';
        return;
      }
      if(e && !/not allowed|not found|signups? not allowed/i.test(e.message))
        console.warn('[hub] signInWithOtp:', e.status, e.message);
      msg.textContent = 'Se este e-mail estiver liberado, o link de acesso chegou na caixa de entrada.';
    });
}

/* ---------- permissões ---------- */
// Erro de TOKEN (sessão salva inválida) não é erro de setup: acontece com token
// expirado, JWT secret rotacionado, ou "issued at future" — iat do access_token à
// frente do relógio que valida (PostgREST). Sem separar os dois, a sessão ruim
// ficava salva e o gate aparecia SEM formulário: recarregar repetia o mesmo erro
// pra sempre, sem caminho de saída.
/* Falha de REDE (offline, 502 da Supabase, timeout) não é credencial ruim. Sem
   separar as duas, um soluço do servidor apagava a sessão salva e cobrava link
   novo por e-mail — o mesmo logout que incomodava todo dia. */
function _falhaDeRede(err){
  if(!err) return false;
  const st = err.status || 0;
  if(st >= 500 || st === 0 || st === 408 || st === 429) return true;
  return /failed to fetch|networkerror|network error|load failed|timeout|abort/i.test(err.message || '');
}
function _sessaoSalva(){
  try {
    const ref = (window.SUPABASE_URL || '').replace(/^https?:\/\//, '').split('.')[0];
    return ref ? !!localStorage.getItem('sb-' + ref + '-auth-token') : false;
  } catch(e){ return false; }
}

function _erroDeToken(msg, status){
  if(status === 401) return true;
  return /jwt|issued at future|token (is )?expired|invalid (claim|token)|PGRST30[13]/i
         .test(msg || '');
}

async function _consultaAcesso(email){
  const sb = window.HUB.sb;
  const [{ data:me, error:meErr }, { data:acc, error:accErr }] = await Promise.all([
    sb.from('allowed_users').select('role,ativo,nome').eq('email', email).maybeSingle(),
    sb.from('user_dashboard_access').select('dashboard').eq('email', email),
  ]);
  return { me, acc, meErr, accErr };
}

async function loadAccess(email){
  const sb = window.HUB.sb;
  let r = await _consultaAcesso(email);
  let falha = r.meErr || r.accErr;

  /* Token VENCIDO não é sessão perdida: o access_token vale 1 hora e a aba que
     ficou aberta ou dormiu volta com ele velho, com o refresh_token ainda bom.
     Antes daqui, um único PGRST301 ("JWT expired") caía direto no signOut local
     e exigia link novo por e-mail — era o "desloga o tempo todo". Agora renova
     e repete a consulta; só desiste se o próprio refresh falhar. */
  if(falha && _erroDeToken(falha.message, falha.status || falha.code)){
    let refErr = null;
    try {
      const res = await sb.auth.refreshSession();
      refErr = res.error;
      if(!refErr && res.data && res.data.session){
        r = await _consultaAcesso(email);
        falha = r.meErr || r.accErr;
      }
    } catch(e){ refErr = e; }
    if(falha && _erroDeToken(falha.message, falha.status || falha.code)){
      const msg = (refErr && refErr.message) || falha.message;
      if(_falhaDeRede(refErr) || _falhaDeRede(falha)){
        console.warn('[hub] servidor não respondeu ao renovar; sessão mantida:', msg);
        return { erro: msg, semRede: true };
      }
      console.warn('[hub] token vencido e refresh não resolveu:', msg);
      return { erro: msg, tokenRuim: true };
    }
  }

  const { me, acc, meErr, accErr } = r;
  // Consulta quebrada (tabela faltando, policy errada) não é a mesma coisa que
  // "não está na lista" — sem separar, um erro de setup parece falta de convite.
  if(meErr) return { erro: 'Não consegui ler a allowlist: ' + meErr.message };
  if(accErr) return { erro: 'Não consegui ler as permissões: ' + accErr.message };
  if(!me)       return { erro: null };                   // autenticou, mas fora da lista
  if(!me.ativo) return { erro: null, inativo: true };
  const all = Object.keys(HUB_DATASETS);
  return { role: me.role, nome: me.nome,
           dashboards: me.role === 'admin' ? all : (acc||[]).map(r=>r.dashboard) };
}

/* ---------- snapshots do bucket privado ---------- */
async function loadData(dashboards){
  const sb = window.HUB.sb, bucket = window.HUB_BUCKET;
  await Promise.all(dashboards.map(async d => {
    const spec = HUB_DATASETS[d];
    if(!spec) return;
    // Snapshot local (assets/data/*.js) vale SO offline. Online o bucket manda:
    // deploy manual com --dir . carrega esses .js (gitignored, mas estao na pasta)
    // e um snapshot velho embutido vencia o dado novo do bucket - foi o que
    // deixou o painel de Indicadores parado em 31/07 com o bucket ja em 31/08.
    // Se o download falhar, o valor embutido continua valendo (fallback).
    if(spec.json && window[spec.json] && HUB_OFFLINE) return;
    const { data, error } = await sb.storage.from(bucket).download(spec.file);
    if(error){ console.warn('[hub] snapshot ausente:', spec.file, error.message); return; }
    try {
      const txt = await data.text();
      if(spec.json) window[spec.json] = JSON.parse(txt);
      // Os HTML com PII (inadimplência, vendas) nunca viram arquivo público:
      // ficam só em memória e entram no iframe via srcdoc (ver renderInad /
      // renderVendas em app.js). Nada de blob: URL de blob tem caminho OPACO,
      // então o <script src="/assets/vendor/..."> de dentro dela não resolve e o
      // Chart.js não carrega.
      else window.HUB[spec.html] = txt;
    } catch(e){ console.warn('[hub] snapshot inválido:', spec.file, e); }
  }));
}

/* ---------- boot ---------- */
async function start(){
  if(HUB_OFFLINE){                                       // demo local via file://
    window.HUB.offline = true;
    window.HUB.dashboards = Object.keys(HUB_DATASETS).filter(d=>{
      if(d==='indicadores') return !!window.IND_DATA;
      if(d==='dre')         return !!window.DRE_DATA;
      if(d==='fluxo')       return !!window.FC_DATA;
      return true;
    });
    hideGate(); window.hubBoot(); return;
  }

  if(!window.supabase || !window.SUPABASE_URL){
    showGate('Configuração do Supabase ausente (assets/config.js).', false); return;
  }
  const sb = window.HUB.sb = window.supabase.createClient(
    window.SUPABASE_URL, window.SUPABASE_ANON_KEY,
    { auth:{ flowType:'pkce', detectSessionInUrl:true, persistSession:true, autoRefreshToken:true } });

  // Quem já está montado não remonta. SIGNED_IN chega várias vezes: refresh de
  // token e, pior, o client do iframe de Projetos avisa o client do hub (mesmo
  // origin, mesmo storageKey). Sem essa trava vira loop — o hub remontava a
  // rota, a rota recriava o iframe, o iframe emitia SIGNED_IN de novo.
  // Começa em undefined, NÃO em null: sem sessão o email também é null, e a
  // trava abaixo engoliria a primeira chamada — o gate nunca apareceria e a
  // página ficaria preta (o .app só aparece depois do boot).
  let sessaoAtual;
  async function onSession(session){
    const email = session ? (session.user.email||'').toLowerCase() : null;
    if(email === sessaoAtual) return;
    sessaoAtual = email;
    if(!session){ window.HUB.email=null; guardarDestino(); showGate('', true); return; }
    try {
      const access = await loadAccess(email);
      // Falhou: volta pra "estado desconhecido" (undefined, não null) pra um
      // próximo evento poder tentar de novo — inclusive um SIGNED_OUT.
      // Token ruim: descarta a sessão salva e devolve o formulário, senão a
      // pessoa fica presa numa tela de erro que recarregar não resolve.
      /* Servidor fora do ar: a sessão fica salva e a pessoa recarrega quando
         voltar. Nada de signOut aqui. */
      if(access.semRede){
        sessaoAtual = undefined;
        showGate('Não consegui falar com o servidor agora. Seu acesso continua válido.',
                 false, true);
        return;
      }
      if(access.tokenRuim){
        sessaoAtual = undefined;
        console.error('[hub] sessão inválida:', access.erro);
        try { await sb.auth.signOut({ scope:'local' }); } catch(e){ /* já era */ }
        window.HUB.email = null;
        showGate('Sua sessão não é mais válida. Peça um novo link de acesso.', true);
        return;
      }
      if(access.erro){                                   // problema de setup, não de convite
        sessaoAtual = undefined;
        console.error('[hub]', access.erro);
        showGate(access.erro, false); return;
      }
      if(!access.role){
        sessaoAtual = undefined;
        showGate(access.inativo ? 'Seu acesso ao hub está desativado.'
                                : 'Seu e-mail não está liberado no hub.', false);
        return;
      }
      Object.assign(window.HUB, { email, role:access.role, nome:access.nome,
                                  dashboards:access.dashboards });
      await loadData(access.dashboards);
      hideGate();
      restaurarDestino();
      window.hubBoot();
    } catch(e){
      // Nada pode escapar daqui: exceção sem tratamento deixaria a tela preta,
      // porque o .app só aparece depois do boot e o gate nunca seria mostrado.
      sessaoAtual = undefined;
      console.error('[hub] falha ao montar a sessão:', e);
      showGate('Não consegui carregar o hub. Recarregue a página.', false);
    }
  }

  if(HUB_URL_TOKENS){
    const { error:setErr } = await sb.auth.setSession(HUB_URL_TOKENS);
    // Tira o token da barra de endereços: fica no histórico e vaza em print.
    history.replaceState(history.state, '', location.pathname + location.search);
    if(setErr) console.error('[hub] setSession:', setErr.message);
  }

  /* O getSession tenta renovar o token e faz retry com espera crescente. Sem
     nada na tela nesse meio-tempo, o hub ficava EM BRANCO — nem gate, nem app —
     e recarregar repetia a mesma tela vazia. Aviso depois de 800ms, e nada de
     formulário: a sessão salva não tem problema nenhum. */
  const avisoLento = setTimeout(()=>showGate('Conectando…', false), 800);
  const res = await sb.auth.getSession();
  clearTimeout(avisoLento);
  const data = res.data || {}, error = res.error;
  if(error) console.error('[hub] getSession:', error.message);
  if(error && !data.session && _sessaoSalva()){
    showGate('Não consegui falar com o servidor agora. Seu acesso continua válido.', false, true);
    return;
  }
  console.info('[hub] sessão:', data.session ? data.session.user.email : 'nenhuma',
               '| erro no link:', HUB_URL_ERR ? HUB_URL_ERR.code : 'nenhum');
  await onSession(data.session);
  sb.auth.onAuthStateChange((ev, session)=>{
    if(ev==='SIGNED_IN' || ev==='SIGNED_OUT') onSession(session);
  });
}

window.hubSignOut = function(){
  if(window.HUB.sb) window.HUB.sb.auth.signOut().then(()=>location.reload());
};

document.addEventListener('DOMContentLoaded', start);

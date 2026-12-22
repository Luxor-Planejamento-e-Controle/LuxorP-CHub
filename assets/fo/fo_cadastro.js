/* Tela do cadastro de naturezas do Fluxo de Caixa do Family Office.
 *
 * Cópia da tela do HPG (14/12/2026; que veio da FPG, do Shiva, do Passivo e do Tarituba) —
 * mesmo desenho: abre DE DENTRO do painel ("Editar cadastro de naturezas" / "← Voltar ao
 * painel"), ↑↓ para ordenar dentro do grupo, troca de grupo, "+ Natureza", pendentes vindas
 * do Bimer, "Gravar cadastro", o quadro "Linhas do Resumo" com o "menos: …". O que é do Family
 * Office (regras em `fo_dados.js`):
 *   - a coluna CENTRO: a linha da planilha é código E centro de custo. Trocar o centro ajusta o
 *     sufixo do código da linha (`01.2.1.02.01@INV`); sem código do Bimer e com centro, a linha
 *     pega o centro inteiro (`@FAROL`); a variação cambial (`@CAMBIO`) é calculada;
 *   - "+ Natureza" pergunta o centro e se a linha é do centro inteiro, e compõe o código;
 *   - no Resumo, o grupo é escolhido pelo CAMINHO (Pessoal existe em três blocos) e a linha de
 *     Receitas diz o bloco: Receita Total ou Deduções (os impostos, antes da Receita Líquida).
 *
 * Onde grava não é assunto daqui: `cb.salvar` (local: abrir_painel.py; no Hub: Supabase).
 * Só o TEXTO muda com o lugar, por `est.remonta`: o abrir_painel.py remonta o painel na
 * hora ao gravar; no Hub o cadastro vale a partir da próxima publicação do Azure. Este
 * arquivo é o MESMO nos dois lugares — mudou aqui, copia lá inteiro.
 *
 * Edição in loco: `input` altera o registro em memória e NÃO re-renderiza (redesenhar a
 * cada tecla tiraria o foco). A tela só se redesenha quando a ESTRUTURA muda.
 */
window.FO_CADASTRO = (function () {
  'use strict';

  var D = window.FO_DADOS;
  var nats = [];              // cópia de trabalho; cada item tem `uid`
  var resumo = { receitas: [], despesas: [] };
  var pendentes = [];
  var origem = 'planilha';
  var geradoEm = '';
  var original = '';
  var filtro = { busca: '', grupo: '' };
  var cb = {};
  var proximoUid = 1;
  var avisoSalvo = '';
  var remonta = false;        // true = gravar já remonta o painel (local); false = Hub
  var NOVO_GRUPO = '__novo__';
  var NCOLS = 7;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function rs(v) {
    return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function limpo(x) {
    var c = Object.assign({}, x);
    Object.keys(c).forEach(function (k) { if (k === 'uid' || k.charAt(0) === '_') delete c[k]; });
    return c;
  }

  function doc() { return { versao: 1, naturezas: nats, resumo: resumo }; }

  function serializar() {
    return JSON.stringify({ n: D.porOrdem(nats).map(limpo), r: resumo });
  }

  function mudou() { return serializar() !== original; }

  function abrir(alvo, est, callbacks) {
    cb = callbacks || {};
    pendentes = est.pendentes || [];
    origem = est.origem || 'planilha';
    geradoEm = est.gerado_em || '';
    filtro = { busca: '', grupo: '' };
    avisoSalvo = est.aviso || '';
    remonta = !!est.remonta;
    carregarDoc(est.doc);
    render(alvo);
  }

  function carregarDoc(d) {
    nats = d.naturezas.map(function (n) {
      return Object.assign({}, n, { centros: Array.isArray(n.centros) ? n.centros.slice() : [], uid: proximoUid++ });
    });
    resumo = JSON.parse(JSON.stringify(d.resumo || { receitas: [], despesas: [] }));
    original = serializar();
  }

  function acha(uid) {
    return nats.find(function (n) { return String(n.uid) === String(uid); });
  }

  function exemploGrupo() {
    var r = D.raizes(nats);
    return (r.despesas[0] || 'Despesas') + ' > Atividades de Investimentos > Novo grupo';
  }

  // ---------------------------------------------------------------- montagem

  function visiveis() {
    var b = filtro.busca.trim().toLowerCase();
    return D.porOrdem(nats).filter(function (n) {
      if (filtro.grupo && D.caminho(n.path) !== filtro.grupo) return false;
      var alvo = n.cod + ' ' + n.nome + ' ' + (n.bimer || []).join(' ') + ' ' + (n.centros || []).join(' ');
      if (b && alvo.toLowerCase().indexOf(b) < 0) return false;
      return true;
    });
  }

  function campo(uid, c, valor, largura, ph, desligado) {
    return '<input class="cpc" data-uid="' + uid + '" data-campo="' + c + '" value="' +
      esc(valor) + '" style="width:' + largura + 'px"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') +
      (desligado ? ' disabled' : '') + '>';
  }

  function seletorGrupo(n) {
    var atual = D.caminho(n.path);
    return '<select class="cpc" data-uid="' + n.uid + '" data-campo="grupo" style="width:380px">' +
      (atual ? '' : '<option value="">— escolha o grupo —</option>') +
      D.caminhos(nats).map(function (p) {
        var k = D.caminho(p);
        return '<option value="' + esc(k) + '"' + (k === atual ? ' selected' : '') + '>' + esc(k) + '</option>';
      }).join('') + '<option value="' + NOVO_GRUPO + '">＋ novo grupo…</option></select>';
  }

  /* O centro da linha. Trocar ajusta o sufixo do código (`D.compor`): é ele que diz, no painel,
     nas movimentações manuais e no Resumo, de que linha se trata. */
  function seletorCentro(n) {
    var atual = (n.centros || [])[0] || '';
    var opc = D.centrosConhecidos(nats);
    if (atual && opc.indexOf(atual) < 0) opc.push(atual);
    return '<select class="cpc" data-uid="' + n.uid + '" data-campo="centro" style="width:190px">' +
      '<option value=""' + (atual ? '' : ' selected') + '>qualquer centro</option>' +
      opc.map(function (c) {
        return '<option value="' + esc(c) + '"' + (c === atual ? ' selected' : '') + '>' + esc(c) + '</option>';
      }).join('') + '</select>';
  }

  function linhaHtml(n, filtrando) {
    var sobe = !filtrando && D.vizinha(nats, n, -1), desce = !filtrando && D.vizinha(nats, n, 1);
    var bimer = n.bimer || [];
    var tipo = D.tipoLinha(n);
    var calc = tipo === 'calculada';
    return '<tr data-uid="' + n.uid + '">' +
      '<td class="nowrap"><button type="button" class="btn-mv" data-mv="-1" data-uid="' + n.uid +
        '" title="subir"' + (sobe ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" class="btn-mv" data-mv="1" data-uid="' + n.uid +
        '" title="descer"' + (desce ? '' : ' disabled') + '>↓</button></td>' +
      '<td>' + campo(n.uid, 'cod', n.cod, 150, 'código', calc) +
        (D.foraDoBloco(n) ? '<div class="sub2" title="o código é de ' +
          (n.aba === 'receitas' ? 'pagamento' : 'recebimento') + ', mas a natureza está em ' +
          esc(n.aba) + '">fora do bloco</div>' : '') + '</td>' +
      '<td>' + campo(n.uid, 'nome', n.nome, 240, 'nome') +
        (n.atualizado_por ? '<div class="sub2">alterado por ' + esc(n.atualizado_por) +
          (n.atualizado_em ? ' em ' + esc(String(n.atualizado_em).slice(0, 10).split('-').reverse().join('/')) : '') +
          '</div>' : '') + '</td>' +
      '<td>' + seletorGrupo(n) + '</td>' +
      '<td>' + (calc ? '<span class="muted" title="' + (n.cod === D.COD_ADICIONAL
                         ? 'Adicional da taxa da Mangalarga, da planilha de fluxo, separado de dentro do 01.1.1.03.01'
                         : 'variação cambial do saldo da Luxor USA') + ', calculada pelo painel">calculada</span>'
                     : seletorCentro(n) +
                       (tipo === 'centro' ? '<div class="sub2" title="sem código do Bimer: tudo o que cai no centro">centro inteiro</div>' : '')) +
        '</td>' +
      '<td>' + (calc ? '<span class="muted">—</span>'
                     : campo(n.uid, 'bimer', bimer.join(', '), 120, tipo === 'centro' ? 'qualquer natureza' : '001875')) +
        (bimer.length > 1 ? '<div class="sub2" title="lançamentos destes códigos do Bimer somam nesta linha">' +
          (bimer.length - 1) + ' de-para</div>' : '') + '</td>' +
      '<td>' + (calc ? '' : '<button type="button" class="btn-lixo" data-uid="' + n.uid +
        '" title="remover do cadastro">&times;</button>') + '</td>' +
    '</tr>';
  }

  function tabelaNaturezas(lista, filtrando) {
    if (!lista.length) {
      return '<tr><td colspan="' + NCOLS + '"><div class="empty">Nenhuma natureza com esses filtros.</div></td></tr>';
    }
    var html = '', ultimo = null;
    lista.forEach(function (n) {
      var k = D.caminho(n.path);
      if (k !== ultimo) {
        var qtd = nats.filter(function (x) { return D.caminho(x.path) === k; }).length;
        html += '<tr class="grupo"><td colspan="' + NCOLS + '">' + (k ? esc(k) : 'Sem grupo') +
          ' <span class="muted">· ' + qtd + '</span></td></tr>';
        ultimo = k;
      }
      html += linhaHtml(n, filtrando);
    });
    return html;
  }

  function cardPendentes() {
    var vivos = D.pendentesVivos(pendentes, nats);
    var quando = geradoEm ? ' · painel de ' + esc(geradoEm) : '';
    if (!vivos.length) {
      return '<div class="card"><div class="card-title"><h2>Pendentes</h2>' +
        '<span class="muted">nenhuma' + quando + '</span></div>' +
        '<div class="muted">Todo lançamento que o Bimer trouxe tem linha no cadastro.</div></div>';
    }
    return '<div class="card destaque"><div class="card-title"><h2>Pendentes</h2>' +
      '<span class="muted">' + vivos.length + quando + '</span></div>' +
      '<div class="muted" style="margin-bottom:10px">Lançamentos do Bimer sem linha no cadastro — ' +
      'a natureza, ou a natureza naquele centro de custo. No painel elas entram no total, no grupo «' +
      esc(D.GRUPO_PENDENTES) + '» — classifique para irem para o grupo certo.</div>' +
      '<div class="tbl-wrap"><table class="data"><thead><tr><th>Código</th><th>Bimer</th>' +
      '<th>Natureza</th><th class="num">Valor no ano</th><th></th></tr></thead><tbody>' +
      vivos.map(function (p, i) {
        return '<tr data-pend="' + i + '"><td>' + esc(p.cod) + '</td><td>' + esc(p.bimer) + '</td>' +
          '<td>' + esc(p.nome) + '</td><td class="num">' + rs(p.valor) + '</td>' +
          '<td class="nowrap"><button type="button" class="btn-ghost" data-pa="' + i +
          '">Incluir no cadastro</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ---------- linhas do Resumo ---------- */

  /* Valor da opção: `c:<código>` ou `g:<caminho completo>` — o nome do grupo sozinho não
     serve, ele se repete. */
  function refValor(aba, ref) {
    ref = ref || {};
    if ('cod' in ref) return 'c:' + ref.cod;
    var achado = D.acharGrupo(nats, aba, ref);
    return 'g:' + (achado.g ? D.caminho(achado.g)
                            : D.caminho((Array.isArray(ref.caminho) ? ref.caminho : []).concat([ref.grupo || ''])));
  }

  function rotuloGrupo(g) {
    return g.length > 1 ? g.slice(1).join(D.SEP) : g[0];
  }

  function seletorRef(aba, i, ref) {
    var atual = refValor(aba, ref), achou = false;
    var opcGrupos = D.gruposDaAba(nats, aba).map(function (g) {
      var v = 'g:' + D.caminho(g); if (v === atual) achou = true;
      return '<option value="' + esc(v) + '"' + (v === atual ? ' selected' : '') + '>grupo · ' +
        esc(rotuloGrupo(g)) + '</option>';
    }).join('');
    var opcNats = D.porOrdem(nats).filter(function (n) { return n.aba === aba; }).map(function (n) {
      var v = 'c:' + n.cod; if (v === atual) achou = true;
      return '<option value="' + esc(v) + '"' + (v === atual ? ' selected' : '') + '>natureza · ' +
        esc(n.cod + ' ' + n.nome) + '</option>';
    }).join('');
    return '<select class="cpc" data-res-aba="' + aba + '" data-res-i="' + i + '" data-res-campo="ref" style="width:460px">' +
      (achou ? '' : '<option value="' + esc(atual) + '" selected>⚠ ' + esc(atual.slice(2)) + ' (não existe mais)</option>') +
      '<optgroup label="Grupos">' + opcGrupos + '</optgroup><optgroup label="Naturezas">' + opcNats + '</optgroup></select>' +
      seletorExceto(aba, i, ref);
  }

  /* "menos: …" de uma linha que aponta para grupo: as naturezas tiradas dele (`exceto`),
     cada uma com × para devolver, e uma lista para tirar mais. */
  function seletorExceto(aba, i, ref) {
    if (!ref || !('grupo' in ref)) return '';
    var achado = D.acharGrupo(nats, aba, ref);
    if (!achado.g) return '';
    var membros = D.membrosDoGrupo(nats, aba, achado.g);
    if (membros.length < 2) return '';
    var exc = Array.isArray(ref.exceto) ? ref.exceto : [];
    var nome = {};
    membros.forEach(function (n) { nome[n.cod] = n.nome; });
    var attrs = ' data-res-aba="' + aba + '" data-res-i="' + i + '"';
    var tiradas = exc.map(function (c) {
      return '<span class="tirada" title="' + esc(c) + '">' + esc(nome[c] || c) +
        '<button type="button" data-res-exc-del="' + esc(c) + '"' + attrs + ' title="devolver ao grupo">&times;</button></span>';
    }).join('');
    var opc = membros.filter(function (n) { return exc.indexOf(n.cod) < 0; }).map(function (n) {
      return '<option value="' + esc(n.cod) + '">' + esc(n.cod + ' ' + n.nome) + '</option>';
    }).join('');
    return '<div class="res-exc">' + (exc.length ? 'menos:' + tiradas : '') +
      (exc.length < membros.length - 1 ? '<select class="cpc" data-res-exc-add="1"' + attrs + '>' +
        '<option value="">' + (exc.length ? '+ tirar outra…' : '+ tirar uma natureza do grupo…') + '</option>' +
        opc + '</select>' : '') + '</div>';
  }

  /* Bloco da linha de Receitas: Receita Total ou Deduções (os impostos, `secao: deducoes`). */
  function seletorSecao(i, l) {
    var ded = l.secao === 'deducoes';
    return '<select class="cpc" data-res-aba="receitas" data-res-i="' + i + '" data-res-campo="secao">' +
      '<option value=""' + (ded ? '' : ' selected') + '>Receita Total</option>' +
      '<option value="deducoes"' + (ded ? ' selected' : '') + '>Deduções</option></select>';
  }

  function cardResumo() {
    var titulo = { receitas: 'Abaixo de Receita Total e em Deduções', despesas: 'Abaixo de Despesa Total' };
    return '<div class="card"><div class="card-title"><h2>Linhas do Resumo</h2>' +
      '<span class="muted">o que a página Resumo mostra abaixo dos totais</span></div>' +
      '<div class="muted" style="margin-bottom:10px">Cada linha soma uma natureza ou um grupo — inteiro, ' +
      'ou menos as naturezas tiradas dele. Em Receitas, o bloco diz se a linha é da Receita Total ou das ' +
      'Deduções (os impostos, que a Receita Líquida desconta). ' +
      'O total continua somando TODAS as naturezas da aba — uma natureza fora destas linhas entra no ' +
      'total e o painel avisa.</div>' +
      D.ABAS.map(function (aba) {
        var linhas = resumo[aba] || [];
        var rec = aba === 'receitas';
        return '<div class="sub2" style="margin:12px 0 6px;font-weight:600;text-transform:uppercase;letter-spacing:.06em">' +
          titulo[aba] + '</div>' +
          '<div class="tbl-wrap"><table class="data cadastro"><thead><tr><th></th><th>Rótulo na tela</th>' +
          (rec ? '<th>Bloco</th>' : '') + '<th>Soma</th><th></th></tr></thead><tbody>' +
          (linhas.length ? linhas.map(function (l, i) {
            return '<tr><td class="nowrap"><button type="button" class="btn-mv" data-res-mv="-1" data-res-aba="' + aba +
                '" data-res-i="' + i + '"' + (i > 0 ? '' : ' disabled') + ' title="subir">↑</button>' +
                '<button type="button" class="btn-mv" data-res-mv="1" data-res-aba="' + aba + '" data-res-i="' + i + '"' +
                (i < linhas.length - 1 ? '' : ' disabled') + ' title="descer">↓</button></td>' +
              '<td><input class="cpc" data-res-aba="' + aba + '" data-res-i="' + i + '" data-res-campo="rotulo" value="' +
                esc(l.rotulo) + '" style="width:280px" placeholder="rótulo"></td>' +
              (rec ? '<td>' + seletorSecao(i, l) + '</td>' : '') +
              '<td>' + seletorRef(aba, i, l.ref) + '</td>' +
              '<td><button type="button" class="btn-lixo" data-res-del="1" data-res-aba="' + aba + '" data-res-i="' + i +
                '" title="tirar do Resumo">&times;</button></td></tr>';
          }).join('') : '<tr><td colspan="' + (rec ? 5 : 4) + '"><div class="empty">Nenhuma linha.</div></td></tr>') +
          '</tbody></table></div>' +
          '<button type="button" class="btn-ghost" data-res-add="' + aba + '" style="margin-top:8px">+ Linha</button>';
      }).join('') + '</div>';
  }

  function render(alvo) {
    var el = alvo || document.getElementById('view');
    var probs = D.problemas(doc());
    var alterados = mudou();
    var lista = visiveis();
    var filtrando = !!(filtro.busca || filtro.grupo);

    el.innerHTML = '' +
      '<div class="tt-cad-topo"><button type="button" class="btn-ghost" id="pcVoltar">← Voltar ao painel</button>' +
        '<h2>Cadastro de naturezas</h2></div>' +
      '<div class="banner"><div><b>Este é o cadastro, não o painel.</b> ' +
        (remonta
          ? 'O painel é montado a partir do Bimer e <b>deste cadastro</b>: ao gravar, ele é ' +
            'remontado na hora com os lançamentos que já vieram do Bimer.'
          : 'O painel é montado no Azure (toda segunda, ou pelo <b>Atualizar agora</b>) ' +
            'a partir do Bimer e <b>deste cadastro</b>: o que você gravar aqui passa a valer na ' +
            '<b>próxima publicação</b>.') +
        ' A ordem das linhas é a ordem do painel; o grupo de cima de tudo é o total (Receitas ou ' +
        'Despesas). Cada linha é uma natureza do Bimer <b>num centro de custo</b> (ou em qualquer ' +
        'centro), como na planilha.' +
        (origem !== 'cadastro'
          ? (remonta ? ' <b>O painel aberto ainda veio da planilha</b> — ao gravar, passa a sair ' +
                       'deste cadastro.'
                     : ' <b>O painel publicado ainda veio da planilha</b> — a próxima publicação ' +
                       'já sai deste cadastro.')
          : '') + '</div></div>' +

      '<div id="pcProbs">' + probsHtml(probs) + '</div>' +

      cardPendentes() +

      '<div class="toolbar">' +
        '<div class="field"><label>Grupo</label><select id="pcGrupo"><option value="">Todos</option>' +
          D.caminhos(nats).map(function (p) {
            var k = D.caminho(p);
            return '<option value="' + esc(k) + '"' + (filtro.grupo === k ? ' selected' : '') + '>' +
              esc(k) + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field cresce"><label>Buscar</label><input type="search" id="pcBusca" ' +
          'placeholder="código, nome, centro ou Bimer" value="' + esc(filtro.busca) + '"></div>' +
        '<div style="flex:1"></div>' +
        '<button class="btn-ghost" id="pcAdd" type="button">+ Natureza</button>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-title"><h2>Naturezas</h2><span class="muted">' + lista.length +
          ' de ' + nats.length + '</span></div>' +
        (filtrando ? '<div class="muted" style="margin-bottom:8px">Com filtro ativo os botões ' +
          '↑ ↓ ficam desligados: mover numa lista filtrada trocaria de lugar com uma linha que ' +
          'você não está vendo.</div>' : '') +
        '<div class="tbl-wrap"><table class="data cadastro" id="pcTabNats"><thead><tr><th></th><th>Código</th>' +
          '<th>Natureza</th><th>Grupo</th>' +
          '<th title="centro de custo da linha; sem código do Bimer, a linha pega o centro inteiro">Centro</th>' +
          '<th title="códigos da natureza no Bimer; mais de um = de-para">Bimer</th>' +
          '<th></th></tr></thead><tbody>' + tabelaNaturezas(lista, filtrando) + '</tbody></table></div>' +
      '</div>' +

      cardResumo() +

      '<div class="cpc-acoes">' +
        '<div class="txt" id="pcStatus">' + esc(statusTexto(alterados, probs)) + '</div>' +
        '<button class="btn-acao" id="pcSalvar" type="button"' +
          (alterados && !probs.length ? '' : ' disabled') + '>Gravar cadastro</button>' +
      '</div>';
    ligar(el);
  }

  function probsHtml(probs) {
    if (!probs.length) return '';
    return '<div class="erro-box"><b>' + probs.length + ' problema(s) — não dá para gravar ' +
      'assim:</b> um cadastro inválido impediria de montar o painel.' +
      '<ul style="margin:6px 0 0 18px">' + probs.slice(0, 8).map(function (p) {
        return '<li>' + esc(p.onde) + ' — ' + esc(p.erro) + '</li>';
      }).join('') + (probs.length > 8 ? '<li>…e mais ' + (probs.length - 8) + '</li>' : '') +
      '</ul></div>';
  }

  function statusTexto(alterados, probs) {
    if (avisoSalvo) return avisoSalvo;
    if (probs.length) return 'Corrija os problemas acima para poder gravar.';
    return alterados ? 'Há alterações não gravadas.' : 'Nada alterado.';
  }

  /* A cada tecla só se tocam o botão, o status e a caixa de problemas — todos FORA das
   * tabelas, então atualizá-los não tira o foco do campo que está sendo digitado. */
  function marcarEstado() {
    var probs = D.problemas(doc());
    var alterados = mudou();
    avisoSalvo = '';
    var b = document.getElementById('pcSalvar');
    var t = document.getElementById('pcStatus');
    var pb = document.getElementById('pcProbs');
    if (pb) pb.innerHTML = probsHtml(probs);
    if (b) b.disabled = !alterados || probs.length > 0;
    if (t) t.textContent = statusTexto(alterados, probs);
  }

  function grupoNovo(txt) {
    var path = D.lerCaminho(txt);
    if (!path.length) return { erro: 'Informe o caminho do grupo.' };
    var aba = D.abaDoCaminho(nats, path);
    if (!aba) {
      var r = D.raizes(nats);
      return { erro: 'O caminho começa por um dos totais: ' +
        [].concat(r.receitas, r.despesas).map(function (x) { return '«' + x + '»'; }).join(', ') + '.' };
    }
    if (path.length < 2) return { erro: 'Abaixo do total, diga o grupo (ex.: ' + path[0] + ' > Novo grupo).' };
    if (path.map(function (p) { return p.trim(); }).indexOf(D.GRUPO_PENDENTES) >= 0) {
      return { erro: '«' + D.GRUPO_PENDENTES + '» é reservado para o painel.' };
    }
    return { path: path, aba: aba };
  }

  // ---------------------------------------------------------------- formulário "Nova natureza"

  /* Natureza nova só entra COMPLETA e sem conflito, no fim do grupo escolhido. O código da
   * linha é composto: o do plano + o sufixo do centro (ou só o sufixo, no centro inteiro).
   * `pre`: {cod, nome, bimer} quando vem de uma pendente (o código já vem com o sufixo do
   * centro, se a pendente é de um centro). */
  function abrirFormulario(pre, el) {
    pre = pre || {};
    var preCentro = D.centroDoCodigo(pre.cod, nats);
    var preBase = String(pre.cod || '').split('@')[0];
    var fundo = document.createElement('div');
    fundo.className = 'modal-fundo';
    var r = D.raizes(nats);
    var centros = D.centrosConhecidos(nats);
    fundo.innerHTML =
      '<div class="modal" id="pcForm" role="dialog" aria-modal="true" aria-labelledby="pcFTitulo">' +
        '<h2 id="pcFTitulo">Nova natureza</h2>' +
        (pre.nome ? '<div class="muted" style="margin-bottom:12px">Vinda do Bimer: <b>' + esc(pre.nome) +
          '</b>' + (pre.bimer ? ' · código ' + esc(pre.bimer) : '') + '</div>' : '') +
        '<div class="form-campo"><label for="pcFNome">Nome</label>' +
          '<input type="text" id="pcFNome" value="' + esc(pre.nome || '') + '" placeholder="como aparece no painel">' +
          '<div class="form-erro" data-erro="nome"></div></div>' +
        '<div class="form-campo"><label for="pcFCentro">Centro de custo</label>' +
          '<select id="pcFCentro"><option value="">qualquer centro</option>' +
          centros.map(function (c) {
            return '<option value="' + esc(c) + '"' + (c === preCentro ? ' selected' : '') + '>' + esc(c) + '</option>';
          }).join('') + '</select>' +
          // estilos em linha: os de `.form-campo input/label` (caixa grande, rótulo em
          // maiúsculas) são para os campos de texto, não para a caixa de marcar
          '<div style="display:flex;gap:8px;align-items:center;margin-top:8px">' +
            '<input type="checkbox" id="pcFInteiro" style="width:16px;height:16px;min-height:0;margin:0;padding:0;flex:none">' +
            '<label for="pcFInteiro" style="display:inline;margin:0;text-transform:none;letter-spacing:0;' +
              'font-size:13px;font-weight:400">linha do centro <b>inteiro</b> — qualquer natureza que cair nele</label></div>' +
          '<div class="form-dica">A planilha separa a mesma natureza por centro (o salário em Brasil-INV, ' +
          'Luxor USA e Brasil-ADM). «Qualquer centro»: a linha pega a natureza vinda de qualquer centro que ' +
          'não tenha linha própria.</div>' +
          '<div class="form-erro" data-erro="centro"></div></div>' +
        '<div class="form-campo" id="pcFCampoCod"><label for="pcFCod">Código do plano</label>' +
          '<input type="text" id="pcFCod" value="' + esc(preBase) + '" placeholder="ex.: 01.2.1.04.03">' +
          '<div class="form-dica" id="pcFCodFinal"></div>' +
          '<div class="form-erro" data-erro="cod"></div></div>' +
        '<div class="form-campo"><label for="pcFGrupo">Grupo</label>' +
          '<select id="pcFGrupo"><option value="">— escolha o grupo —</option>' +
          D.caminhos(nats).map(function (c) {
            var k = D.caminho(c);
            return '<option value="' + esc(k) + '">' + esc(k) + '</option>';
          }).join('') + '<option value="' + NOVO_GRUPO + '">＋ criar novo grupo…</option></select>' +
          '<input type="text" id="pcFNovoGrupo" hidden style="margin-top:8px" placeholder="' + esc(exemploGrupo()) + '">' +
          '<div class="form-dica" id="pcFDicaGrupo" hidden>Do total até o grupo, separado por &gt;. O total ' +
            'decide a página: ' + esc([].concat(r.receitas, r.despesas).join(', ')) + '.</div>' +
          '<div class="form-erro" data-erro="grupo"></div></div>' +
        '<div class="form-campo" id="pcFCampoBimer"><label for="pcFBimer">Código do Bimer</label>' +
          '<input type="text" id="pcFBimer" value="' + esc(pre.bimer || '') + '" placeholder="ex.: 001875">' +
          '<div class="form-dica">O código da natureza no Bimer (6 dígitos, com os zeros). ' +
          'É por ele (e pelo centro) que os lançamentos chegam a esta linha. Mais de um, separados por ' +
          'vírgula, soma outras naturezas do Bimer aqui (de-para).</div>' +
          '<div class="form-erro" data-erro="bimer"></div></div>' +
        '<div class="form-falta" id="pcFFalta"></div>' +
        '<div class="form-acoes">' +
          '<button type="button" class="btn-ghost" id="pcFCancel">Cancelar</button>' +
          '<button type="button" class="btn-acao" id="pcFAdd" disabled>Adicionar ao cadastro</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(fundo);

    function v(id) { return fundo.querySelector('#' + id); }

    function grupoEscolhido() {
      var g = v('pcFGrupo').value;
      if (g === NOVO_GRUPO) return grupoNovo(v('pcFNovoGrupo').value);
      if (!g) return {};
      var path = g.split(D.SEP);
      return { path: path, aba: D.abaDoCaminho(nats, path) };
    }

    function avaliar() {
      var e = {}, falta = [];
      var centro = v('pcFCentro').value, inteiro = !!centro && v('pcFInteiro').checked;
      var nome = v('pcFNome').value.trim(), base = v('pcFCod').value.trim().split('@')[0];
      var bimer = inteiro ? [] : D.lerBimer(v('pcFBimer').value), g = grupoEscolhido();
      var cod = inteiro ? D.compor('', centro) : D.compor(base, centro);
      if (!nome) falta.push('nome');
      if (inteiro) {
        var donoC = nats.find(function (n) { return D.tipoLinha(n) === 'centro' && (n.centros || []).indexOf(centro) >= 0; });
        if (donoC) e.centro = 'O centro ' + centro + ' já tem a linha «' + donoC.nome + '».';
      } else if (!base) {
        falta.push('código do plano');
      } else if (!/^01(\.\d+)+$/.test(base)) {
        e.cod = 'Fora do formato 01.x.x.xx.xx.';
      }
      if (!e.cod && cod) {
        var dono = nats.find(function (n) { return String(n.cod).trim() === cod; });
        if (dono) e.cod = 'O código ' + cod + ' já é de «' + dono.nome + '».';
      }
      if (!inteiro) {
        if (!bimer.length) falta.push('código do Bimer');
        else if (!bimer.every(function (b) { return D.BIMER.test(b); })) e.bimer = '6 dígitos, com os zeros (ex.: 001875).';
        else {
          // a MESMA regra de `D.problemas`: cada (código do Bimer, centro) — ou código sem
          // centro — em uma linha só
          bimer.forEach(function (b) {
            var donoB = nats.find(function (n) {
              var t = D.tipoLinha(n);
              if ((n.bimer || []).indexOf(b) < 0) return false;
              return centro ? t === 'codigo_centro' && (n.centros || []).indexOf(centro) >= 0 : t === 'codigo';
            });
            if (donoB) e.bimer = 'O código ' + b + (centro ? ' no centro ' + centro : ' (sem centro)') +
              ' já pertence a «' + donoB.nome + '».';
          });
        }
      }
      if (g.erro) e.grupo = g.erro;
      else if (!g.path) falta.push('grupo');
      return { erros: e, falta: falta, nome: nome, cod: cod, bimer: bimer, centros: centro ? [centro] : [],
               path: g.path, aba: g.aba, inteiro: inteiro };
    }

    function atualizar() {
      var centro = v('pcFCentro').value;
      v('pcFInteiro').disabled = !centro;
      if (!centro) v('pcFInteiro').checked = false;
      var inteiro = v('pcFInteiro').checked;
      v('pcFCampoCod').hidden = inteiro;
      v('pcFCampoBimer').hidden = inteiro;
      var r2 = avaliar();
      v('pcFCodFinal').textContent = r2.cod ? 'Código da linha no painel: ' + r2.cod : '';
      fundo.querySelectorAll('[data-erro]').forEach(function (x) {
        x.textContent = r2.erros[x.getAttribute('data-erro')] || '';
      });
      v('pcFFalta').textContent = r2.falta.length ? 'Falta preencher: ' + r2.falta.join(', ') + '.' : '';
      v('pcFAdd').disabled = Object.keys(r2.erros).length > 0 || r2.falta.length > 0;
    }

    function sujo() {
      return v('pcFNome').value !== (pre.nome || '') || v('pcFCod').value !== preBase ||
        !!v('pcFGrupo').value || v('pcFBimer').value !== (pre.bimer || '') ||
        v('pcFCentro').value !== preCentro || v('pcFInteiro').checked;
    }

    function fechar(forcado) {
      if (!forcado && sujo() && !window.confirm('Descartar o que foi preenchido?')) return;
      document.removeEventListener('keydown', teclas, true);
      fundo.remove();
    }

    function adicionar() {
      if (v('pcFAdd').disabled) return;
      var r2 = avaliar();
      var n = { ordem: D.ordemNoFimDoGrupo(nats, r2.path, null), aba: r2.aba, cod: r2.cod,
                nome: r2.nome, bimer: r2.bimer, centros: r2.centros, path: r2.path, uid: proximoUid++ };
      nats.push(n);
      filtro = { busca: '', grupo: '' };
      avisoSalvo = 'Natureza «' + n.nome + '» adicionada ao grupo «' + D.caminho(n.path) +
        '». Falta gravar o cadastro para valer.';
      fechar(true);
      render(el);
      var linha = el.querySelector('tr[data-uid="' + n.uid + '"]');
      if (linha) { linha.scrollIntoView({ block: 'center' }); linha.classList.add('nova'); }
    }

    function teclas(ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); fechar(false); return; }
      if (ev.key !== 'Tab') return;
      var foc = Array.prototype.filter.call(fundo.querySelectorAll('input, select, button'),
        function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; });
      if (!foc.length) return;
      var primeiro = foc[0], ultimo = foc[foc.length - 1];
      if (ev.shiftKey && document.activeElement === primeiro) { ev.preventDefault(); ultimo.focus(); }
      else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primeiro.focus(); }
    }
    document.addEventListener('keydown', teclas, true);

    fundo.addEventListener('input', atualizar);
    fundo.addEventListener('change', atualizar);
    v('pcFGrupo').addEventListener('change', function () {
      var novo = v('pcFGrupo').value === NOVO_GRUPO;
      v('pcFNovoGrupo').hidden = !novo;
      v('pcFDicaGrupo').hidden = !novo;
      if (novo) v('pcFNovoGrupo').focus();
      atualizar();
    });
    v('pcFCancel').onclick = function () { fechar(false); };
    v('pcFAdd').onclick = adicionar;
    atualizar();
    (pre.nome ? v('pcFGrupo') : v('pcFNome')).focus();
  }

  // ---------------------------------------------------------------- eventos

  function ligar(el) {
    document.getElementById('pcVoltar').onclick = function () {
      if (mudou() && !window.confirm('Há alterações não gravadas no cadastro. Voltar ao painel e descartá-las?')) return;
      if (cb.voltar) cb.voltar();
    };

    var tb = el.querySelector('#pcTabNats tbody');
    if (tb) {
      tb.addEventListener('input', function (ev) {
        var alvo = ev.target.closest('input.cpc');
        if (!alvo) return;
        var n = acha(alvo.getAttribute('data-uid'));
        if (!n) return;
        var c = alvo.getAttribute('data-campo');
        n[c] = c === 'bimer' ? D.lerBimer(alvo.value) : alvo.value;
        marcarEstado();
      });

      tb.addEventListener('change', function (ev) {
        var sc = ev.target.closest('select.cpc[data-campo="centro"]');
        if (sc) {
          // o sufixo do código acompanha o centro; a linha do centro inteiro (sem Bimer) vira
          // `@<sufixo>`, e sem centro fica inválida — a caixa de problemas avisa
          var nc = acha(sc.getAttribute('data-uid'));
          nc.centros = sc.value ? [sc.value] : [];
          nc.cod = D.compor(String(nc.cod || '').split('@')[0], sc.value);
          render(el);
          return;
        }
        var alvo = ev.target.closest('select.cpc[data-campo="grupo"]');
        if (!alvo) return;
        var n = acha(alvo.getAttribute('data-uid'));
        var g;
        if (alvo.value === NOVO_GRUPO) {
          var digitado = window.prompt('Caminho do novo grupo, do total até o grupo, separado por ">".\n' +
            'Ex.: ' + exemploGrupo());
          if (digitado === null) { render(el); return; }
          g = grupoNovo(digitado);
          if (g.erro) { window.alert(g.erro); render(el); return; }
        } else {
          var path = alvo.value.split(D.SEP);
          g = { path: path, aba: D.abaDoCaminho(nats, path) };
        }
        n.path = g.path;
        n.aba = g.aba;
        n.ordem = D.ordemNoFimDoGrupo(nats, g.path, n);
        render(el);
      });

      tb.addEventListener('click', function (ev) {
        var mv = ev.target.closest('.btn-mv');
        if (mv && !mv.disabled) {
          if (D.mover(nats, acha(mv.getAttribute('data-uid')), parseInt(mv.getAttribute('data-mv'), 10))) render(el);
          return;
        }
        var lixo = ev.target.closest('.btn-lixo');
        if (lixo) {
          var n = acha(lixo.getAttribute('data-uid'));
          if (window.confirm('Remover «' + (n.nome || n.cod || 'esta natureza') + '» do cadastro?\n\n' +
              'Se o Bimer ainda trouxer lançamento com o código dela, ela volta como PENDENTE ' +
              '(o valor não some do painel).')) {
            nats = nats.filter(function (x) { return x !== n; });
            render(el);
          }
        }
      });
    }

    /* linhas do Resumo: rótulo é in loco (sem re-render); o resto mexe na estrutura */
    var linhaRes = function (x) {
      return resumo[x.getAttribute('data-res-aba')][parseInt(x.getAttribute('data-res-i'), 10)];
    };
    el.querySelectorAll('input[data-res-campo="rotulo"]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        linhaRes(inp).rotulo = inp.value;
        marcarEstado();
      });
    });
    el.querySelectorAll('select[data-res-campo="secao"]').forEach(function (s) {
      s.addEventListener('change', function () {
        var l = linhaRes(s);
        if (s.value) l.secao = s.value; else delete l.secao;
        marcarEstado();
      });
    });
    el.querySelectorAll('select[data-res-campo="ref"]').forEach(function (s) {
      s.addEventListener('change', function () {
        var v = s.value, aba = s.getAttribute('data-res-aba');
        linhaRes(s).ref = v.indexOf('c:') === 0 ? { cod: v.slice(2) }
                                                 : D.refDoGrupo(nats, aba, v.slice(2).split(D.SEP));
        render(el);
      });
    });
    /* `exceto`: trocar o grupo da linha (acima) recomeça sem nada tirado, de propósito —
       os códigos tirados de um grupo não têm por que valer para outro */
    el.querySelectorAll('select[data-res-exc-add]').forEach(function (s) {
      s.addEventListener('change', function () {
        if (!s.value) return;
        var ref = linhaRes(s).ref;
        ref.exceto = (Array.isArray(ref.exceto) ? ref.exceto : []).concat([s.value]);
        render(el);
      });
    });
    el.querySelectorAll('[data-res-exc-del]').forEach(function (b) {
      b.onclick = function () {
        var ref = linhaRes(b).ref, c = b.getAttribute('data-res-exc-del');
        ref.exceto = (ref.exceto || []).filter(function (x) { return x !== c; });
        if (!ref.exceto.length) delete ref.exceto;
        render(el);
      };
    });
    el.querySelectorAll('[data-res-mv]').forEach(function (b) {
      b.onclick = function () {
        var lst = resumo[b.getAttribute('data-res-aba')], i = parseInt(b.getAttribute('data-res-i'), 10);
        var j = i + parseInt(b.getAttribute('data-res-mv'), 10);
        if (j < 0 || j >= lst.length) return;
        var t = lst[i]; lst[i] = lst[j]; lst[j] = t;
        render(el);
      };
    });
    el.querySelectorAll('[data-res-del]').forEach(function (b) {
      b.onclick = function () {
        var lst = resumo[b.getAttribute('data-res-aba')], i = parseInt(b.getAttribute('data-res-i'), 10);
        if (!window.confirm('Tirar «' + lst[i].rotulo + '» do Resumo?\n\nAs naturezas dela continuam ' +
            'no total; só a linha de detalhe sai da página Resumo.')) return;
        lst.splice(i, 1);
        render(el);
      };
    });
    el.querySelectorAll('[data-res-add]').forEach(function (b) {
      b.onclick = function () {
        var aba = b.getAttribute('data-res-add');
        var gs = D.gruposDaAba(nats, aba);
        var g = gs[1] || gs[0];
        if (!g) return;
        resumo[aba].push({ rotulo: g[g.length - 1], ref: D.refDoGrupo(nats, aba, g) });
        render(el);
      };
    });

    var gr = document.getElementById('pcGrupo');
    if (gr) gr.onchange = function (e) { filtro.grupo = e.target.value; render(el); };

    var busca = document.getElementById('pcBusca');
    if (busca) {
      var t = null;
      busca.oninput = function (e) {
        filtro.busca = e.target.value;
        clearTimeout(t);
        t = setTimeout(function () {
          render(el);
          var b = document.getElementById('pcBusca');
          if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
        }, 250);
      };
    }

    var add = document.getElementById('pcAdd');
    if (add) add.onclick = function () { abrirFormulario({}, el); };

    el.querySelectorAll('[data-pa]').forEach(function (b) {
      b.onclick = function () {
        var p = D.pendentesVivos(pendentes, nats)[parseInt(b.getAttribute('data-pa'), 10)];
        if (p) abrirFormulario({ cod: p.cod, nome: p.nome, bimer: p.bimer }, el);
      };
    });

    var salvar = document.getElementById('pcSalvar');
    if (salvar) {
      salvar.onclick = async function () {
        var probs = D.problemas(doc());
        if (probs.length) { render(el); return; }
        salvar.disabled = true;
        document.getElementById('pcStatus').textContent =
          remonta ? 'gravando e remontando o painel…' : 'gravando…';
        try {
          var gravado = await cb.salvar({ naturezas: D.porOrdem(nats).map(limpo), resumo: resumo });
          carregarDoc(gravado);
          if (remonta) origem = 'cadastro';
          avisoSalvo = remonta
            ? 'Cadastro gravado e painel remontado — volte ao painel para ver.'
            : 'Cadastro gravado. O painel reflete na próxima publicação (ou agora: volte ao ' +
              'painel e use Atualizar agora).';
          render(el);
        } catch (e) {
          salvar.disabled = false;
          document.getElementById('pcStatus').textContent = 'não foi possível gravar: ' + e.message;
        }
      };
    }
  }

  return { abrir: abrir, mudou: mudou, _nats: function () { return nats; }, _resumo: function () { return resumo; } };
})();

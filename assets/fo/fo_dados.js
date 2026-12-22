/* Regras PURAS do cadastro de naturezas do Fluxo de Caixa do Family Office.
 *
 * Cópia do `fo_dados.js` do HPG (14/12/2026; que veio da FPG, do Shiva, do Passivo e do
 * Tarituba), com o que é deste ramo — espelho de `shared_fo/cadastro.py`:
 *   - a LINHA é código E centro de custo (a planilha soma por SUMIFS de código e centro):
 *     cada natureza tem `bimer` (ids) e `centros` (nomes do Bimer), e há quatro tipos de linha
 *     (`tipoLinha`): código (`01.1.1.03.02`), código + centro (`01.2.1.02.01@INV`), centro
 *     inteiro (`@FAROL`, sem código do Bimer) e a calculada (`@CAMBIO`, a variação cambial);
 *   - o código do painel conta a mesma história que `bimer` e `centros`: o sufixo é o do
 *     centro (`SUFIXO`, `sufixo`);
 *   - um lançamento acha UMA linha: código único, e cada (código do Bimer, centro) — ou o centro
 *     inteiro, ou o código sem centro — em uma linha só. O MESMO código do Bimer em várias
 *     linhas de centros diferentes é o normal aqui (o salário em Brasil-INV, Luxor USA, Adm);
 *   - a aba pode ter MAIS DE UMA raiz (Receitas: Receita Total e Impostos);
 *   - nomes de grupo se repetem (Pessoal em três blocos): a linha do Resumo que aponta para
 *     grupo leva `caminho` (os grupos acima dele) quando o nome sozinho é ambíguo, e pode ter
 *     `secao: "deducoes"` (o bloco dos impostos, entre a Receita Total e a Receita Líquida).
 * Do HPG ficam: `bimer` é LISTA (o 2º código é de-para), `exceto` no grupo do Resumo.
 *
 * Nada de rede nem de DOM aqui: é o que deixa testar a regra sem abrir tela.
 *
 * O ESPELHO: `problemas()` repete `validar()` do `shared_fo/cadastro.py`, que o extrator roda
 * antes de montar. Lá um cadastro inválido derruba a montagem; aqui ele impede de GRAVAR. Se
 * uma das duas regras mudar, a outra muda junto — `_teste_espelho.py` roda as duas sobre os
 * mesmos documentos.
 */
var FO_DADOS = (function () {
  'use strict';

  var SEP = ' › ';
  var ABAS = ['receitas', 'despesas'];
  var PREFIXOS_RECEITA = ['01.1.'];
  var GRUPO_PENDENTES = 'Pendentes — fora do cadastro';
  var SECOES = ['deducoes'];
  var COD_CAMBIO = '@CAMBIO';
  /* o Adicional da taxa da Mangalarga, separado de dentro do 01.1.1.03.01 (16/12/2026) */
  var COD_ADICIONAL = '@ADICIONAL';
  var CALCULADAS = {};
  CALCULADAS[COD_CAMBIO] = 'a variação cambial';
  CALCULADAS[COD_ADICIONAL] = 'o Adicional da Mangalarga';
  var SUFIXO = {
    'BRASIL - INV': 'INV', 'BRASIL - ADM': 'ADM', 'US - INV': 'US', 'US - ADM': 'USADM',
    'BRASIL - GERAL': 'GERAL', 'FAROL': 'FAROL', 'REEMBOLSO AGRONEGOCIOS': 'AGRO',
    'REEMBOLSO FAZENDA PG': 'FPG'
  };
  var COD = /^(01(\.\d+)+)?(@[A-Z]+)?$/;
  /* 6 dígitos EXATOS: a ponte compara texto, e "1875" não casa com o "001875" que a API
   * devolve — a natureza viraria pendente sem motivo aparente. */
  var BIMER = /^\d{6}$/;

  function texto(v) {
    return String(v === null || v === undefined ? '' : v).trim();
  }

  /* Lista de códigos do Bimer a partir do que se digita: "000150, 001875". */
  function lerBimer(s) {
    return String(s || '').split(/[,;\s]+/).map(texto).filter(Boolean);
  }

  function sufixo(centro) {
    var c = texto(centro);
    return SUFIXO[c] || c.toUpperCase().replace(/[^A-Z]/g, '');
  }

  /* O código da linha no painel: o do plano com o sufixo do centro; só o sufixo na linha do
   * centro inteiro. */
  function compor(base, centro) {
    base = texto(base).split('@')[0];
    return centro ? base + '@' + sufixo(centro) : base;
  }

  function tipoLinha(n) {
    if (Object.prototype.hasOwnProperty.call(CALCULADAS, texto(n.cod))) return 'calculada';
    var bimer = (Array.isArray(n.bimer) ? n.bimer : []).filter(function (b) { return texto(b); });
    var centros = (Array.isArray(n.centros) ? n.centros : []).filter(function (c) { return texto(c); });
    if (!bimer.length) return 'centro';
    return centros.length ? 'codigo_centro' : 'codigo';
  }

  /* Centros que a tela oferece: os conhecidos e os que o cadastro já usa. */
  function centrosConhecidos(nats) {
    var vistos = {}, saida = [];
    Object.keys(SUFIXO).concat([].concat.apply([], (nats || []).map(function (n) {
      return Array.isArray(n.centros) ? n.centros : [];
    }))).forEach(function (c) {
      c = texto(c);
      if (c && !vistos[c]) { vistos[c] = true; saida.push(c); }
    });
    return saida;
  }

  /* O centro de um código do painel pelo sufixo (`01.2.1.02.01@USADM` -> US - ADM). */
  function centroDoCodigo(cod, nats) {
    var suf = texto(cod).split('@')[1];
    if (!suf) return '';
    return centrosConhecidos(nats).find(function (c) { return sufixo(c) === suf; }) || '';
  }

  function normalizar(doc) {
    doc = doc || {};
    if (doc.naturezas !== undefined && doc.naturezas !== null && !Array.isArray(doc.naturezas)) {
      throw new Error('o cadastro está com formato inválido: `naturezas` não é uma lista');
    }
    var resumo = doc.resumo || {};
    // cópia funda do `exceto` e do `caminho`: com Object.assign a lista seria a MESMA do
    // documento de origem, e editar a linha na tela mexeria no que foi carregado
    var linha = function (l) {
      var ref = Object.assign({}, l.ref);
      if (Array.isArray(ref.exceto)) ref.exceto = ref.exceto.slice();
      if (Array.isArray(ref.caminho)) ref.caminho = ref.caminho.slice();
      var out = { rotulo: l.rotulo, ref: ref };
      if ('secao' in l) out.secao = l.secao;
      return out;
    };
    return Object.assign({}, doc, {
      versao: doc.versao || 1,
      naturezas: (doc.naturezas || []).map(function (n) {
        return Object.assign({}, n, {
          cod: n.cod === undefined ? '' : n.cod, nome: n.nome === undefined ? '' : n.nome,
          bimer: Array.isArray(n.bimer) ? n.bimer.slice() : (n.bimer ? [n.bimer] : []),
          centros: Array.isArray(n.centros) ? n.centros.slice() : (n.centros ? n.centros : []),
          path: Array.isArray(n.path) ? n.path.slice() : (n.path === undefined ? [] : n.path)
        });
      }),
      resumo: {
        receitas: (resumo.receitas || []).map(linha),
        despesas: (resumo.despesas || []).map(linha)
      }
    });
  }

  function porOrdem(nats) {
    return nats.slice().sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }

  function caminho(path) { return (path || []).join(SEP); }

  function lerCaminho(s) {
    return String(s || '').split(/[>›]/).map(texto).filter(Boolean);
  }

  function caminhos(nats) {
    var vistos = {}, saida = [];
    porOrdem(nats).forEach(function (n) {
      var k = caminho(n.path);
      if (Array.isArray(n.path) && n.path.length && !vistos[k]) { vistos[k] = true; saida.push(n.path.slice()); }
    });
    return saida;
  }

  /* {aba: [raízes]} na ordem do cadastro — o Family Office tem duas em Receitas. */
  function raizes(nats) {
    var r = {};
    ABAS.forEach(function (a) { r[a] = []; });
    porOrdem(nats).forEach(function (n) {
      if (ABAS.indexOf(n.aba) >= 0 && Array.isArray(n.path) && n.path.length) {
        var t = texto(n.path[0]);
        if (r[n.aba].indexOf(t) < 0) r[n.aba].push(t);
      }
    });
    return r;
  }

  function abaDoCaminho(nats, path) {
    var r = raizes(nats), raiz = texto((path || [])[0]);
    for (var i = 0; i < ABAS.length; i++) if (r[ABAS[i]].indexOf(raiz) >= 0) return ABAS[i];
    return null;
  }

  function abaDoCodigo(cod) {
    if (texto(cod) === COD_ADICIONAL) return 'receitas';
    var c = texto(cod).split('@')[0];
    for (var i = 0; i < PREFIXOS_RECEITA.length; i++) if (c.indexOf(PREFIXOS_RECEITA[i]) === 0) return 'receitas';
    return 'despesas';
  }

  function foraDoBloco(n) {
    return ABAS.indexOf(n.aba) >= 0 && texto(n.cod) !== '' && abaDoCodigo(n.cod) !== n.aba;
  }

  /* Grupos de uma aba pelo CAMINHO COMPLETO (lista de nomes, da raiz ao grupo), na ordem do
   * cadastro — os nomes se repetem, o caminho não. */
  function gruposDaAba(nats, aba) {
    var vistos = {}, saida = [];
    porOrdem(nats).forEach(function (n) {
      if (n.aba !== aba || !Array.isArray(n.path)) return;
      var p = n.path.map(texto);
      for (var k = 1; k <= p.length; k++) {
        var g = p.slice(0, k), chave = caminho(g);
        if (!vistos[chave]) { vistos[chave] = true; saida.push(g); }
      }
    });
    return saida;
  }

  /* Referência de grupo para um caminho completo: `caminho` só quando o nome é ambíguo (o mesmo
   * que a semente gera, `extrair_fo._ref_grupo`). */
  function refDoGrupo(nats, aba, g) {
    var nome = g[g.length - 1];
    var iguais = gruposDaAba(nats, aba).filter(function (x) { return x[x.length - 1] === nome; });
    var ref = { grupo: nome };
    if (iguais.length > 1) ref.caminho = g.slice(0, -1);
    return ref;
  }

  /* {g: caminho completo} ou {erro} de uma referência `{grupo, caminho?}`. */
  function acharGrupo(nats, aba, ref) {
    var nome = texto(ref.grupo), grupos = gruposDaAba(nats, aba);
    if ('caminho' in ref && ref.caminho !== undefined) {
      if (!Array.isArray(ref.caminho) || !ref.caminho.every(function (p) { return typeof p === 'string'; })) {
        return { erro: '«caminho» precisa ser uma lista de nomes de grupo' };
      }
      var alvo = caminho(ref.caminho.map(texto).concat([nome]));
      var g = grupos.find(function (x) { return caminho(x) === alvo; });
      return g ? { g: g } : { erro: 'o grupo «' + alvo + '» não existe na aba ' + aba };
    }
    var achados = grupos.filter(function (x) { return x[x.length - 1] === nome; });
    if (!achados.length) return { erro: 'o grupo «' + nome + '» não existe mais na aba ' + aba };
    if (achados.length > 1) return { erro: 'há ' + achados.length + ' grupos «' + nome + '» — diga qual pelo caminho' };
    return { g: achados[0] };
  }

  /* Naturezas da aba dentro do grupo de caminho completo `g`, na ordem do cadastro. */
  function membrosDoGrupo(nats, aba, g) {
    var k = g.length;
    return porOrdem(nats).filter(function (n) {
      return n.aba === aba && Array.isArray(n.path) && n.path.length >= k &&
        caminho(n.path.slice(0, k).map(texto)) === caminho(g);
    });
  }

  /* ----------------------------------------------------------- validação */

  function repetidos(erros, rotulo, valores) {
    var cont = {};
    valores.forEach(function (v) {
      if (v === '' || v === null || v === undefined) return;
      cont[v] = (cont[v] || 0) + 1;
    });
    Object.keys(cont).forEach(function (v) {
      if (cont[v] > 1) erros.push({ onde: rotulo, erro: 'repetido em ' + cont[v] + ' naturezas: ' + v });
    });
  }

  /* As regras do tipo de linha (`_validar_linha` do Python). */
  function problemasDaLinha(n, rot, cod, erros) {
    var bimer = n.bimer, centros = n.centros === undefined ? [] : n.centros;
    if (!Array.isArray(bimer)) {
      erros.push({ onde: rot, erro: '«bimer» precisa ser uma lista (vazia na linha do centro inteiro)' });
      return;
    }
    if (!Array.isArray(centros) || !centros.every(function (c) { return typeof c === 'string' && c.trim(); })) {
      erros.push({ onde: rot, erro: '«centros» precisa ser uma lista de nomes de centro de custo' });
      return;
    }
    if (!bimer.every(function (b) { return typeof b === 'string' && BIMER.test(b.trim()); })) {
      erros.push({ onde: rot, erro: 'código do Bimer precisa ter 6 dígitos, com os zeros (ex.: 001875)' });
    }
    var partes = cod.split('@'), base = partes[0], temArroba = cod.indexOf('@') >= 0, suf = partes[1] || '';
    var tipo = tipoLinha(n);
    if (tipo === 'calculada') {
      if (bimer.length || centros.length) {
        erros.push({ onde: rot, erro: CALCULADAS[cod] + ' é calculada — sem código do Bimer nem centro' });
      }
    } else if (tipo === 'centro') {
      if (!centros.length) {
        erros.push({ onde: rot, erro: 'linha sem código do Bimer precisa de um centro de custo (é a linha do centro inteiro)' });
      } else if (centros.length > 1) {
        erros.push({ onde: rot, erro: 'a linha do centro inteiro é de UM centro só' });
      } else if (base || suf !== sufixo(centros[0])) {
        erros.push({ onde: rot, erro: 'a linha do centro inteiro ' + centros[0] + ' tem o código @' + sufixo(centros[0]) });
      }
    } else if (tipo === 'codigo_centro') {
      if (centros.length > 1) {
        erros.push({ onde: rot, erro: 'a linha de código + centro é de UM centro só' });
      } else if (!base || suf !== sufixo(centros[0])) {
        erros.push({ onde: rot, erro: 'no centro ' + centros[0] + ' o código da linha termina em @' + sufixo(centros[0]) });
      }
    } else if (temArroba) {
      erros.push({ onde: rot, erro: 'linha sem centro de custo não leva @ no código' });
    }
  }

  /* [{onde, erro}]; vazio = pode gravar. As MESMAS regras do validar() do Python. */
  function problemas(doc) {
    if (!doc || typeof doc !== 'object' || !Array.isArray(doc.naturezas)) {
      return [{ onde: 'documento', erro: 'sem a lista `naturezas`' }];
    }
    var erros = [], nats = doc.naturezas;
    if (!nats.length) erros.push({ onde: 'documento', erro: 'o cadastro não tem nenhuma natureza' });

    nats.forEach(function (n, i) {
      if (!n || typeof n !== 'object') { erros.push({ onde: 'natureza #' + (i + 1), erro: 'não é um objeto' }); return; }
      var rot = 'natureza #' + (i + 1) + ' (' + (texto(n.cod) || '?') + ')';
      var cod = typeof n.cod === 'string' ? n.cod.trim() : '';
      if (!cod || !COD.test(cod)) {
        erros.push({ onde: rot, erro: 'código fora do formato 01.x.x.xx.xx, 01.x.x.xx.xx@CENTRO ou @CENTRO' });
      } else {
        problemasDaLinha(n, rot, cod, erros);
      }
      if (typeof n.nome !== 'string' || !n.nome.trim()) erros.push({ onde: rot, erro: 'nome vazio' });
      if (ABAS.indexOf(n.aba) < 0) erros.push({ onde: rot, erro: 'aba precisa ser receitas ou despesas' });
      if (!Array.isArray(n.path) || !n.path.length ||
          !n.path.every(function (p) { return typeof p === 'string' && p.trim(); })) {
        erros.push({ onde: rot, erro: 'sem grupo' });
      } else if (n.path.map(texto).indexOf(GRUPO_PENDENTES) >= 0) {
        erros.push({ onde: rot, erro: '«' + GRUPO_PENDENTES + '» é reservado para o painel' });
      }
      if (typeof n.ordem !== 'number' || !isFinite(n.ordem)) erros.push({ onde: rot, erro: '`ordem` não numérica' });
    });

    var obj = nats.filter(function (n) { return n && typeof n === 'object'; });
    var lista = function (n, k) {
      return Array.isArray(n[k]) ? n[k].filter(function (x) { return typeof x === 'string'; }).map(texto) : [];
    };
    var doTipo = function (t) { return obj.filter(function (n) { return tipoLinha(n) === t; }); };
    var pares = function (ns, f) { return [].concat.apply([], ns.map(f)); };
    // um lançamento tem de achar UMA linha (ver o topo)
    repetidos(erros, 'código', obj.map(function (n) { return texto(n.cod); }));
    repetidos(erros, 'ordem', obj.map(function (n) { return n.ordem; }));
    repetidos(erros, 'centro inteiro', pares(doTipo('centro'), function (n) { return lista(n, 'centros'); }));
    repetidos(erros, 'código do Bimer + centro', pares(doTipo('codigo_centro'), function (n) {
      return pares(lista(n, 'bimer'), function (b) {
        return lista(n, 'centros').map(function (c) { return b + ' no centro ' + c; });
      });
    }));
    repetidos(erros, 'código do Bimer (sem centro)', pares(doTipo('codigo'), function (n) { return lista(n, 'bimer'); }));

    // linhas do Resumo: cada uma aponta para natureza ou grupo QUE EXISTE na aba (grupo
    // ambíguo pede o caminho); o `exceto` de um grupo só tira naturezas de DENTRO dele, e
    // nunca todas; `secao` só `deducoes`, só em receitas
    var resumo = doc.resumo || {};
    ABAS.forEach(function (aba) {
      var cods = {};
      obj.forEach(function (n) { if (n.aba === aba) cods[texto(n.cod)] = true; });
      (resumo[aba] || []).forEach(function (l, i) {
        var rot = 'linha ' + (i + 1) + ' do Resumo (' + aba + ')';
        if (!l || typeof l.rotulo !== 'string' || !l.rotulo.trim()) { erros.push({ onde: rot, erro: 'sem rótulo' }); return; }
        rot += ' «' + l.rotulo + '»';
        var ref = l.ref || {};
        if ('secao' in l && (SECOES.indexOf(l.secao) < 0 || aba !== 'receitas')) {
          erros.push({ onde: rot, erro: '«secao» só pode ser deducoes, e só em receitas' });
        }
        if ('cod' in ref) {
          if (!cods[texto(ref.cod)]) erros.push({ onde: rot, erro: 'a natureza ' + ref.cod + ' não está na aba ' + aba });
          if ('exceto' in ref || 'caminho' in ref) erros.push({ onde: rot, erro: '«exceto» e «caminho» só valem para grupo, não para natureza' });
        } else if ('grupo' in ref) {
          var achado = acharGrupo(obj, aba, ref);
          if (achado.erro) {
            erros.push({ onde: rot, erro: achado.erro });
          } else if ('exceto' in ref) {
            var exc = ref.exceto;
            var dentro = {};
            membrosDoGrupo(obj, aba, achado.g).forEach(function (n) { dentro[texto(n.cod)] = true; });
            if (!Array.isArray(exc) || !exc.every(function (c) { return typeof c === 'string'; })) {
              erros.push({ onde: rot, erro: '«exceto» precisa ser uma lista de códigos' });
            } else {
              var fora = exc.filter(function (c) { return !dentro[c]; });
              if (fora.length) {
                erros.push({ onde: rot, erro: 'tira ' + fora.join(', ') + ', que não está no grupo «' + ref.grupo + '»' });
              } else if (!Object.keys(dentro).some(function (c) { return exc.indexOf(c) < 0; })) {
                erros.push({ onde: rot, erro: 'tira todas as naturezas do grupo' });
              }
            }
          }
        } else {
          erros.push({ onde: rot, erro: 'não aponta para natureza nem grupo' });
        }
      });
    });
    return erros;
  }

  /* ----------------------------------------------------------- pendentes */

  /* Lista que o extrator publicou (D.pendentes), menos o que já foi cadastrado AQUI depois —
   * senão quem classifica continuaria vendo a pendente até a próxima montagem. Some quando o
   * código da linha já existe, ou quando a pendente é de código sem centro e o código do Bimer
   * já tem linha sem centro. Pelo código do Bimer sozinho, não: o salário tem linha em
   * Brasil-INV, e a pendente dele em US - ADM continua pendente. */
  function pendentesVivos(itens, nats) {
    var livre = {}, cod = {};
    nats.forEach(function (n) {
      cod[texto(n.cod)] = true;
      if (tipoLinha(n) === 'codigo') {
        (Array.isArray(n.bimer) ? n.bimer : []).forEach(function (b) { livre[texto(b)] = true; });
      }
    });
    return (itens || []).filter(function (p) {
      if (cod[texto(p.cod)]) return false;
      return !(texto(p.cod).indexOf('@') < 0 && texto(p.bimer) && livre[texto(p.bimer)]);
    });
  }

  /* ----------------------------------------------------------- ordem */

  function ordemApos(nats, ref) {
    var seg = nats.map(function (n) { return n.ordem; }).filter(function (o) { return o > ref; });
    if (!seg.length) return ref + 10;
    var prox = Math.min.apply(null, seg);
    return prox - ref > 1 ? ref + Math.floor((prox - ref) / 2) : null;
  }

  function renumerar(nats) {
    porOrdem(nats).forEach(function (n, i) { n.ordem = (i + 1) * 10; });
    return nats;
  }

  function ordemNoFimDoGrupo(nats, path, exceto) {
    var outras = nats.filter(function (n) { return n !== exceto; });
    var k = caminho(path), raiz = texto((path || [])[0]);
    var doGrupo = outras.filter(function (n) { return caminho(n.path) === k; });
    var daAba = outras.filter(function (n) { return texto((n.path || [])[0]) === raiz; });
    var base = doGrupo.length ? doGrupo : (daAba.length ? daAba : outras);
    var ref = base.length ? Math.max.apply(null, base.map(function (n) { return n.ordem; })) : 0;
    var o = ordemApos(outras, ref);
    if (o !== null) return o;
    renumerar(nats);
    return ordemNoFimDoGrupo(nats, path, exceto);
  }

  function vizinha(nats, n, dir) {
    var ord = porOrdem(nats), i = ord.indexOf(n), j = i + dir;
    if (i < 0 || j < 0 || j >= ord.length) return null;
    return caminho(ord[j].path) === caminho(n.path) ? ord[j] : null;
  }

  function mover(nats, n, dir) {
    var v = vizinha(nats, n, dir);
    if (!v) return false;
    var t = n.ordem; n.ordem = v.ordem; v.ordem = t;
    return true;
  }

  return {
    SEP: SEP, ABAS: ABAS, GRUPO_PENDENTES: GRUPO_PENDENTES, COD: COD, BIMER: BIMER,
    COD_CAMBIO: COD_CAMBIO, COD_ADICIONAL: COD_ADICIONAL, CALCULADAS: CALCULADAS, SUFIXO: SUFIXO,
    normalizar: normalizar, lerBimer: lerBimer, porOrdem: porOrdem, caminho: caminho,
    lerCaminho: lerCaminho, caminhos: caminhos, raizes: raizes, abaDoCaminho: abaDoCaminho,
    abaDoCodigo: abaDoCodigo, foraDoBloco: foraDoBloco, gruposDaAba: gruposDaAba,
    refDoGrupo: refDoGrupo, acharGrupo: acharGrupo, membrosDoGrupo: membrosDoGrupo,
    sufixo: sufixo, compor: compor, tipoLinha: tipoLinha, centrosConhecidos: centrosConhecidos,
    centroDoCodigo: centroDoCodigo,
    problemas: problemas, pendentesVivos: pendentesVivos,
    ordemApos: ordemApos, renumerar: renumerar, ordemNoFimDoGrupo: ordemNoFimDoGrupo,
    vizinha: vizinha, mover: mover
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FO_DADOS;

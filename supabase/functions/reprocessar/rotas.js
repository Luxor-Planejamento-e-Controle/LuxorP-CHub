// Para onde cada painel vai no Azure — a tabela que decide o destino do "Atualizar agora".
//
// POR QUE UMA TABELA (05/10/2026). Antes havia UM par de secrets, AZURE_REPROCESSAR_URL/
// KEY, que nasceu como "a rota do Automacoes" e virou a base compartilhada quando a
// inadimplência ganhou rota própria. Apontar esse par para a rota da inadimplência (o que
// aconteceu em 05/10, 09:25) fez todo painel que NÃO é inadimplência receber "painel
// desconhecido" — e a inadimplência seguia funcionando, então nada parecia quebrado.
//
// Agora cada destino tem o PRÓPRIO par de secrets, com dono, e nenhum é base do outro:
// mexer num não derruba o outro. E a rota esperada de cada destino fica aqui no código —
// secret apontando para a rota de outro destino vira erro que diz qual secret está errado,
// em vez de um 400 do Azure que parece problema do painel.
//
// Painel novo com botão: entra aqui. Painel fora da tabela recebe 400 na própria Edge
// Function, antes de chegar ao Azure.
//
// JavaScript puro e sem Deno.env de propósito: `destino` recebe as variáveis de fora, e
// o teste (assets/test_rotas_reprocessar.py) roda este arquivo no Chromium do CI.

const AUTOMACOES = {
  url: 'AZURE_AUTOMACOES_URL', chave: 'AZURE_AUTOMACOES_KEY',
  rota: '/api/reprocessar',            // reprocessar_painel, repo Automacoes (Leonardo)
}
const INADIMPLENCIA = {
  url: 'AZURE_INADIMPLENCIA_URL', chave: 'AZURE_INADIMPLENCIA_KEY',
  rota: '/api/pc/inadimplencia',       // pc_inadimplencia, luxor-planejamento-functions (Arthur)
}
// Vendas entrou no main em 09/10 derivando do par antigo — que naquele dia estava com a
// chave do pc_inadimplencia, recusada pelo pc_vendas. Aqui ganha o próprio par, como os
// outros: a chave é a do pc_vendas e mais nenhuma.
const VENDAS = {
  url: 'AZURE_VENDAS_URL', chave: 'AZURE_VENDAS_KEY',
  rota: '/api/pc/vendas',              // pc_vendas, luxor-planejamento-functions (Arthur)
}

// Decks do Comitê FO e do Board (11/2026, saíram do Power BI): os dois vão para a mesma
// função, que lê o `painel` do pedido para saber qual deck refazer.
const APRESENTACOES = {
  url: 'AZURE_APRESENTACOES_URL', chave: 'AZURE_APRESENTACOES_KEY',
  rota: '/api/pc/apresentacoes',       // pc_apresentacoes, luxor-planejamento-functions (Arthur)
}

// Indicadores Financeiros (18/11/2026): a função dispara na Azure os mesmos dois Container
// App Jobs do agendamento (financial-indicators-job e depois hub-indicadores-job).
const INDICADORES = {
  url: 'AZURE_INDICADORES_URL', chave: 'AZURE_INDICADORES_KEY',
  rota: '/api/pc/indicadores',         // pc_indicadores, luxor-planejamento-functions (Arthur)
}
export const ROTAS = {
  indicadores: INDICADORES,
  saldo_bancario: AUTOMACOES,
  controle_pagamentos: AUTOMACOES,
  tarituba: AUTOMACOES,
  shiva: AUTOMACOES,
  passivo: AUTOMACOES,
  fpg: AUTOMACOES,
  hpg: AUTOMACOES,
  fo: AUTOMACOES,
  // Notas de Débito (11/2026): sem botão "Atualizar agora" — a conferência é pedida ao abrir
  // o painel, e a ação `enviar` (os e-mails marcados) vai pela mesma rota.
  notas_debito: AUTOMACOES,
  // Descontos SulAmérica (11/2026): igual às Notas — a releitura da planilha é pedida ao abrir,
  // e as ações `enviar`/`reenviar` (o e-mail do mês) vão pela mesma rota.
  descontos_sulamerica: AUTOMACOES,
  inadimplencia: INADIMPLENCIA,
  vendas: VENDAS,
  comite_fo: APRESENTACOES,
  board_fo: APRESENTACOES,
  carta: APRESENTACOES,
}

/* {url, chave} do destino do painel, ou {erro, status} dizendo o que falta.
 * `env(nome)` devolve o valor da variável (Deno.env.get na função publicada). */
export function destino(painel, env) {
  const d = Object.prototype.hasOwnProperty.call(ROTAS, painel) ? ROTAS[painel] : null
  if (!d) return { erro: 'este painel não tem "Atualizar agora"', status: 400 }

  const url = (env(d.url) || '').trim()
  const chave = (env(d.chave) || '').trim()
  if (!url || !chave) return { erro: `${d.url}/${d.chave} não configurados`, status: 500 }

  let caminho
  try {
    caminho = new URL(url).pathname.replace(/\/+$/, '')
  } catch {
    return { erro: `${d.url} não é uma URL válida`, status: 500 }
  }
  if (caminho !== d.rota) {
    return { erro: `${d.url} aponta para ${caminho || '/'}, mas este painel vai para ${d.rota}`,
             status: 500 }
  }
  return { url, chave }
}

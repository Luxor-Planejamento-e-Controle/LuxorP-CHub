// Porteiro do botão "Atualizar agora" dos painéis.
//
// O painel roda no navegador, num site público: não pode carregar chave nenhuma do
// Azure. Esta função é o intermediário — ela está do lado de dentro, confere quem pediu
// e só então chama o Azure com a chave que guarda.
//
//     painel --JWT do usuário--> [esta função] --chave da função--> Azure --fila--> ETL
//
// DOIS CONTROLES, EM CAMADAS DIFERENTES:
//
//   aqui       quem é a pessoa e se ela pode ver ESTE painel (hub_can), a mesma regra
//              que decide o que ela enxerga no hub — não uma segunda lista para manter
//   no Azure   se este painel pode ser reprocessado (lista fechada em shared_reprocessar)
//
// Cada destino no Azure tem o próprio par de secrets (tabela em rotas.js), e cada chave é
// a da FUNÇÃO de destino, NÃO a master key do Function App. Se este projeto for
// comprometido, o que se perde é "alguém reprocessa um painel", não o controle de todas
// as automações.
//
// Deploy: automático pelo workflow `funcoes` a cada push na main. Secrets:
//   supabase secrets set AZURE_AUTOMACOES_URL=.../api/reprocessar        AZURE_AUTOMACOES_KEY=<reprocessar_painel>
//   supabase secrets set AZURE_INADIMPLENCIA_URL=.../api/pc/inadimplencia AZURE_INADIMPLENCIA_KEY=<pc_inadimplencia>
//   supabase secrets set AZURE_VENDAS_URL=.../api/pc/vendas               AZURE_VENDAS_KEY=<pc_vendas>

// Versão FIXA (18/11/2026): com `@2` o bundle pegava a última publicada no JSR, e a 2.119.1
// saiu apontando para um @supabase/auth-js que ainda não existia no npm — o deploy quebrou
// sem mudança nenhuma aqui. 2.119.0 é a do último deploy verde. Subir à mão, conferindo.
import { createClient } from 'jsr:@supabase/supabase-js@2.119.0'
import { destino } from './rotas.js'

// O JWT viaja no header Authorization, não em cookie, então o navegador nunca o manda
// sozinho — não há o risco de CSRF que faria '*' ser imprudente aqui. Ainda assim dá
// para fechar por origem definindo HUB_ORIGENS, se um dia o hub tiver domínio fixo.
const ORIGENS = (Deno.env.get('HUB_ORIGENS') ?? '*')
  .split(',').map((o) => o.trim()).filter(Boolean)

/* O supabase-js manda mais cabeçalhos do que os óbvios — `x-client-info` em toda
 * requisição, e `x-supabase-api-version` nas versões novas. Se o preflight não autorizar
 * TODOS, o navegador bloqueia a chamada antes de sair, e o supabase-js reporta isso como
 * "Failed to send a request to the Edge Function" — erro de envio para um problema de
 * permissão de cabeçalho.
 *
 * Foi assim que o botão quebrou em produção passando em todos os testes: curl não faz
 * preflight sozinho, e o teste de navegador interceptava a rota antes da rede. O preflight
 * de verdade só acontece contra a função publicada.
 *
 * Por isso aqui se ECOA o que o navegador pediu, em vez de manter uma lista à mão que
 * envelhece a cada versão do supabase-js. Ecoar não afrouxa nada: quem decide o acesso é
 * o JWT conferido abaixo, e CORS nunca foi controle de autorização — só impede que OUTRA
 * página use a sessão de quem está no navegador. */
const CABECALHOS_PADRAO = 'authorization, content-type, apikey, x-client-info, ' +
  'x-supabase-api-version'

/* Quanto esperar o Azure ENFILEIRAR o pedido. Com o app quente leva menos de 1 s, mas o
 * Function App é Flex Consumption: numa instância fria, o worker Python importa as
 * automações todas antes de atender, e isso já passou de 20 s — em 22/12/2026 o "Enviar
 * e-mail" da SulAmérica caiu em "Signal timed out" com o pedido nunca chegando à fila.
 * 140 s é o máximo com folga: o Supabase corta com 504 qualquer Edge Function que fique
 * 150 s sem responder (em todos os planos), e aí quem clicou veria um "non-2xx" genérico
 * em vez da mensagem abaixo. Não subir para perto de 150. */
const AZURE_ESPERA_MS = 140_000

function cors(req: Request): Record<string, string> {
  const origem = req.headers.get('Origin') ?? ''
  const permitida = ORIGENS.includes('*') ? '*'
    : (ORIGENS.includes(origem) ? origem : '')
  const pedidos = req.headers.get('Access-Control-Request-Headers')
  return {
    'Access-Control-Allow-Origin': permitida,
    'Access-Control-Allow-Headers': pedidos || CABECALHOS_PADRAO,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin, Access-Control-Request-Headers',
  }
}

function json(req: Request, corpo: unknown, status: number): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return json(req, { erro: 'use POST' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) {
    return json(req, { erro: 'não autenticado' }, 401)
  }

  // `acao` e `mes` são opcionais: o botão do Trello do Tarituba é uma AÇÃO do painel, não
  // uma republicação. Passam adiante sem interpretação — quem decide o que vale é a lista
  // fechada do Azure (shared_reprocessar.jobs.ACOES), e o acesso continua sendo o
  // hub_can() do PAINEL: quem vê o painel pode disparar a ação dele, e nenhuma outra.
  //
  // `nomes` (Notas de Débito, 11/2026): os e-mails marcados no painel para a ação `enviar`.
  // Aqui só se corta o tamanho (até 20 textos de até 60 caracteres); o Azure valida o formato
  // de novo e confere cada nome contra o lote — só sai o que está pronto e ainda não foi.
  let painel = ''
  let acao: string | undefined
  let mes: number | string | undefined
  let nomes: string[] | undefined
  try {
    const corpo = (await req.json()) ?? {}
    painel = String(corpo.painel ?? '').trim()
    if (corpo.acao != null) acao = String(corpo.acao).slice(0, 40)
    if (typeof corpo.mes === 'number' || typeof corpo.mes === 'string') {
      mes = String(corpo.mes).slice(0, 4)
    }
    if (Array.isArray(corpo.nomes)) {
      nomes = corpo.nomes.slice(0, 20).map((n: unknown) => String(n).slice(0, 60))
    }
  } catch {
    return json(req, { erro: 'corpo inválido' }, 400)
  }
  if (!painel) return json(req, { erro: 'informe o painel' }, 400)

  // Client COM o crachá de quem clicou: é o que faz hub_can() enxergar o e-mail certo.
  // Com a service_role aqui, hub_can() avaliaria o robô e liberaria tudo para todos.
  const sb = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: auth } } },
  )

  const { data: usuario, error: erroUsuario } = await sb.auth.getUser()
  if (erroUsuario || !usuario?.user) {
    return json(req, { erro: 'não autenticado' }, 401)
  }

  const { data: pode, error: erroPode } = await sb.rpc('hub_can', { dash: painel })
  if (erroPode) {
    return json(req, { erro: `falha ao verificar acesso: ${erroPode.message}` }, 500)
  }
  if (pode !== true) {
    // Mesma resposta para "não tem acesso" e "painel não existe": distinguir contaria a
    // quem não pode entrar quais painéis existem.
    return json(req, { erro: 'sem acesso a este painel' }, 403)
  }

  // Destino por painel, cada um com o próprio par de secrets — ver rotas.js. Depois do
  // hub_can de propósito: antes dele, "painel sem botão" contaria a quem não tem acesso
  // quais painéis existem.
  //
  // `if (d.erro)` e não `'erro' in d`: o TS normaliza a união inferida do .js com os
  // campos que faltam como opcionais, e aí o `in` não estreita — o deno check reprovava
  // (achado do Arthur na revisão). O `?? 500` é só para o compilador: todo ramo de erro
  // do rotas.js já define `status`.
  const d = destino(painel, (nome: string) => Deno.env.get(nome))
  if (d.erro) return json(req, { erro: d.erro }, d.status ?? 500)
  const { url, chave } = d

  let resposta: Response
  try {
    resposta = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-functions-key': chave },
      body: JSON.stringify({ painel, acao, mes, nomes, pedido_por: usuario.user.email }),
      signal: AbortSignal.timeout(AZURE_ESPERA_MS),
    })
  } catch (e) {
    // Desistir aqui não cancela nada no Azure: se ele estava só acordando, pode ainda
    // enfileirar depois. Por isso a mensagem não afirma que o pedido se perdeu — manda
    // conferir antes de repetir. (Repetir é seguro nos envios de e-mail: a trava do mês,
    // no Azure, recusa o segundo.)
    return json(req, {
      erro: `o Azure não respondeu em ${AZURE_ESPERA_MS / 1000} s (${e}). Recarregue a ` +
        'página daqui a alguns minutos para ver se o pedido entrou antes de tentar de novo.',
    }, 502)
  }

  const texto = await resposta.text()
  if (!resposta.ok) {
    return json(req, { erro: `Azure recusou (${resposta.status}): ${texto}` }, 502)
  }

  let detalhe: unknown = texto
  try { detalhe = JSON.parse(texto) } catch { /* texto puro serve */ }

  return json(req, {
    aceito: true,
    painel,
    acao,
    pedido_por: usuario.user.email,
    azure: detalhe,
  }, 202)
})

// ScentIQ — webhook Hotmart (PREPARAÇÃO, ainda não ativado)
// Sem as variáveis de ambiente abaixo, responde 503 e não altera nada,
// portanto não quebra o site estático atual nem a venda por código.
// Nenhum segredo neste arquivo. Configurar na Vercel (Settings > Env Vars):
//   HOTMART_HOTTOK, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Depois cadastrar na Hotmart a URL:
//   https://scentiq-colecao-inteligente.vercel.app/api/hotmart-webhook

const ATIVA = new Set([
  "PURCHASE_APPROVED",
  "PURCHASE_COMPLETE",
  "SUBSCRIPTION_REACTIVATION",
]);
const DESATIVA = new Set([
  "PURCHASE_CANCELED",
  "PURCHASE_REFUNDED",
  "PURCHASE_CHARGEBACK",
  "SUBSCRIPTION_CANCELLATION",
  "PURCHASE_EXPIRED",
]);

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  const { HOTMART_HOTTOK, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!HOTMART_HOTTOK || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ ok: false, error: "webhook nao configurado" });
  }

  // Validação do token da Hotmart (header x-hotmart-hottok ou campo hottok)
  const token = req.headers["x-hotmart-hottok"] || (req.body && req.body.hottok);
  if (!token || token !== HOTMART_HOTTOK) {
    return res.status(401).json({ ok: false });
  }

  const body = req.body || {};
  const evento = body.event || "";
  const data = body.data || {};
  const email = ((data.buyer && data.buyer.email) || "").toLowerCase();
  const transaction = (data.purchase && data.purchase.transaction) || null;
  const subscription =
    (data.subscription && (data.subscription.subscriber_code || data.subscription.id)) || null;

  if (!email || (!ATIVA.has(evento) && !DESATIVA.has(evento))) {
    return res.status(200).json({ ok: true, ignored: evento || "sem evento" });
  }

  const ativo = ATIVA.has(evento);
  const headers = {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };

  // Auditoria do evento
  await fetch(`${SUPABASE_URL}/rest/v1/hotmart_eventos`, {
    method: "POST",
    headers,
    body: JSON.stringify({ evento, email, transaction, payload: body }),
  }).catch(() => {});

  // Upsert do assinante por e-mail
  const r = await fetch(`${SUPABASE_URL}/rest/v1/assinantes?on_conflict=email`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      email,
      status: ativo ? "ativo" : "inativo",
      hotmart_transaction: transaction,
      hotmart_subscription: subscription,
      inicio: ativo ? new Date().toISOString() : undefined,
      cancelado_em: ativo ? null : new Date().toISOString(),
      ultimo_evento: evento,
      atualizado_em: new Date().toISOString(),
    }),
  });

  if (!r.ok) return res.status(502).json({ ok: false });
  return res.status(200).json({ ok: true, email, status: ativo ? "ativo" : "inativo" });
};

// ScentIQ — configuração pública do login individual.
// Retorna apenas valores públicos por desenho (URL do projeto e chave anon,
// protegida por RLS). Nunca retorna service role nem hottok.
module.exports = async (req, res) => {
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(503).json({ ok: false, error: "login nao configurado" });
  }
  res.setHeader("Cache-Control", "public, max-age=300");
  return res.status(200).json({ supabaseUrl: SUPABASE_URL, supabaseAnonKey: SUPABASE_ANON_KEY });
};

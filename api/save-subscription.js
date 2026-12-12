import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

export default async function handler(req, res) {
  if (req.method === 'POST') {
    const { subscription, userId } = req.body
    if (!subscription || !userId) return res.status(400).json({ error: 'Missing data' })

    const { error } = await supabase
      .from('push_subscriptions')
      .upsert({ user_id: userId, subscription }, { onConflict: 'user_id' })

    if (error) return res.status(500).json({ error: error.message })
    return res.status(200).json({ success: true })
  }

  // Turn notifications off: remove this device's subscription
  if (req.method === 'DELETE') {
    const { userId, endpoint } = req.body
    if (!userId || !endpoint) return res.status(400).json({ error: 'Missing data' })

    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', userId)
      .eq('subscription->>endpoint', endpoint)

    if (error) return res.status(500).json({ error: error.message })
    return res.status(200).json({ success: true })
  }

  res.status(405).end()
}

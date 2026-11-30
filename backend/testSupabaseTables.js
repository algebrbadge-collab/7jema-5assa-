import supabase from './config/supabase.js';

async function test() {
  console.log('Testing Supabase REST client...');

  const { data: barbers, error: bErr } = await supabase.from('barbers').select('*').limit(3);
  console.log('barbers:', bErr ? bErr.message : `Found ${barbers.length} barbers`);

  const { data: shops, error: sErr } = await supabase.from('shops').select('*').limit(3);
  console.log('shops:', sErr ? sErr.message : `Found ${shops.length} shops`);

  const { data: users, error: uErr } = await supabase.from('users').select('*').limit(3);
  console.log('users:', uErr ? uErr.message : `Found ${users.length} users`);
}

test();

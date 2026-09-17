import { redirect } from 'next/navigation';
import { TrackerAppClient } from '../components/TrackerAppClient';
import { createClient } from '../lib/supabase/server';

export default async function Page() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  return <TrackerAppClient userId={user.id} email={user.email ?? ''} />;
}

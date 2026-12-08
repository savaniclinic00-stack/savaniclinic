import ReceptionistShell from '@/components/ReceptionistShell';
import { getAuthenticatedUser } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function ReceptionistLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthenticatedUser();
  if (!user) redirect('/login');
  if (user.role !== 'receptionist') redirect('/patients');
  return <ReceptionistShell>{children}</ReceptionistShell>;
}

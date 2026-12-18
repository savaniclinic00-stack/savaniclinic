import BillingWorkspace from '@/components/BillingWorkspace';

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ appointmentId?: string | string[] }>;
}) {
  const { appointmentId } = await searchParams;
  return (
    <BillingWorkspace
      initialAppointmentId={typeof appointmentId === 'string' ? appointmentId : undefined}
    />
  );
}

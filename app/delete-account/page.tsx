import type { Metadata } from 'next';
import LegalPage from '@/components/legal/LegalPage';
import DeleteAccount from './DeleteAccount';

export const metadata: Metadata = {
  title: 'Delete your account | Duemet',
  description: 'How to permanently delete your Duemet account and personal data.',
};

export default function DeleteAccountPage() {
  return (
    <LegalPage current="delete">
      <DeleteAccount />
    </LegalPage>
  );
}
